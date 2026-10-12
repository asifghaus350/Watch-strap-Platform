const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const ActivityLog = require("../src/models/ActivityLog");
const RevokedToken = require("../src/models/RevokedToken");
const User = require("../src/models/User");
const googleService = require("../src/modules/auth/google.service");
const { generateToken } = require("../src/utils/jwt");

beforeAll(db.connect);
beforeEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
  await db.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.GOOGLE_CLIENT_ID;
  googleService.resetKeyCache();
});
afterAll(db.disconnect);

const login = (email, password = "Password123") => api().post("/api/auth/login").send({ email, password });

describe("signing out", () => {
  it("ends only this device's session on sign-out", async () => {
    await createUser({ email: "asha@example.com" });
    const phone = (await login("asha@example.com")).body.data.token;
    const laptop = (await login("asha@example.com")).body.data.token;
    expect(jwt.decode(phone).jti).toEqual(expect.any(String));
    expect(jwt.decode(phone).jti).not.toBe(jwt.decode(laptop).jti);

    expect((await api().post("/api/auth/logout").set(bearer(phone))).status).toBe(200);

    expect((await api().get("/api/auth/profile").set(bearer(phone))).status).toBe(401);
    expect((await api().get("/api/auth/profile").set(bearer(laptop))).status).toBe(200);
    const revoked = await RevokedToken.findOne().lean();
    expect(revoked.expiresAt.getTime()).toBe(jwt.decode(phone).exp * 1000);
  });

  it("ends every session with sign out everywhere", async () => {
    await createUser({ email: "asha@example.com" });
    const phone = (await login("asha@example.com")).body.data.token;
    const laptop = (await login("asha@example.com")).body.data.token;

    const res = await api().post("/api/auth/logout-all").set(bearer(laptop));
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Signed out on every device");

    expect((await api().get("/api/auth/profile").set(bearer(phone))).status).toBe(401);
    expect((await api().get("/api/auth/profile").set(bearer(laptop))).status).toBe(401);
    expect((await login("asha@example.com")).status).toBe(200);
  });

  it("logs an admin signing out everywhere", async () => {
    const { token } = await createAdmin({ name: "Store Admin" });
    await api().post("/api/auth/logout-all").set(bearer(token));
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect((await ActivityLog.findOne({ action: "account.logout_all" }).lean()).summary).toBe("Signed out on every device");
  });

  it("still accepts older tokens without an id until they expire", async () => {
    const { user } = await createUser();
    const old = jwt.sign({ sub: String(user._id), role: "customer", tv: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });

    expect((await api().get("/api/auth/profile").set(bearer(old))).status).toBe(200);
    expect((await api().post("/api/auth/logout").set(bearer(old))).status).toBe(200);
  });
});

describe("Google sign-in", () => {
  const CLIENT_ID = "1234-test.apps.googleusercontent.com";
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "key-1", alg: "RS256", use: "sig" };

  /** A Google-style ID token signed with our test key. */
  const idToken = (claims = {}, { kid = "key-1", key = privateKey, expiresIn = "1h" } = {}) =>
    jwt.sign(
      { sub: "google-sub-1", email: "meera@gmail.com", email_verified: true, name: "Meera Iyer", picture: "https://lh3.googleusercontent.com/a/x", ...claims },
      key,
      { algorithm: "RS256", keyid: kid, audience: CLIENT_ID, issuer: "https://accounts.google.com", expiresIn }
    );

  const mockCerts = (keys = [jwk]) =>
    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      headers: { get: () => "public, max-age=19000" },
      json: async () => ({ keys }),
    });

  const google = (credential) => api().post("/api/auth/google").send({ credential });

  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
  });

  it("tells the storefront whether Google sign-in is on", async () => {
    expect((await api().get("/api/auth/google/config")).body.data).toEqual({ enabled: true, clientId: CLIENT_ID });
    delete process.env.GOOGLE_CLIENT_ID;
    expect((await api().get("/api/auth/google/config")).body.data).toEqual({ enabled: false, clientId: null });
    expect((await google(idToken())).status).toBe(503);
  });

  it("creates a customer for a new Google account, who can later set a password", async () => {
    const fetchMock = mockCerts();

    const res = await google(idToken());
    expect(res.status).toBe(201);
    expect(res.body.data.created).toBe(true);
    expect(res.body.data.user).toMatchObject({ name: "Meera Iyer", email: "meera@gmail.com", googleId: "google-sub-1", role: "customer" });
    expect(res.body.data.user.emailVerifiedAt).toEqual(expect.any(String));
    expect(fetchMock).toHaveBeenCalledWith(googleService.GOOGLE_CERTS_URL);

    const token = res.body.data.token;
    expect((await api().get("/api/auth/profile").set(bearer(token))).body.data.user.hasPassword).toBe(false);
    expect((await api().put("/api/auth/change-password").set(bearer(token)).send({ newPassword: "Meera@12345" })).status).toBe(200);

    // The keys are cached: a second sign-in does not fetch them again.
    expect((await google(idToken())).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await User.countDocuments()).toBe(1);
  });

  it("links an existing account with the same email, which can still use its password", async () => {
    mockCerts();
    const { user } = await createUser({ name: "Meera Iyer", email: "meera@gmail.com" });

    const res = await google(idToken());
    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(String(user._id));
    expect((await User.findById(user._id).lean()).googleId).toBe("google-sub-1");
    expect((await login("meera@gmail.com")).status).toBe(200);
  });

  it("finds the account by its Google id after the email changes", async () => {
    mockCerts();
    const { user } = await createUser({ email: "old@example.com", googleId: "google-sub-1" });

    const res = await google(idToken({ email: "meera@gmail.com" }));
    expect(res.body.data.user._id).toBe(String(user._id));
    expect(await User.countDocuments()).toBe(1);
  });

  it("refuses tokens that are not Google's, not for this store, expired or unverified", async () => {
    mockCerts();
    const { privateKey: otherKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });

    expect((await google(idToken({}, { key: otherKey }))).status).toBe(401);
    expect((await google(jwt.sign({ sub: "x", email: "a@b.c", email_verified: true }, privateKey, { algorithm: "RS256", keyid: "key-1", audience: "someone-else", issuer: "https://accounts.google.com" }))).status).toBe(401);
    expect((await google(idToken({}, { expiresIn: -10 }))).status).toBe(401);
    const unverified = await google(idToken({ email_verified: false }));
    expect(unverified.status).toBe(401);
    expect(unverified.body.message).toMatch(/email is not verified/);
    expect((await google("not-a-google-token-at-all")).status).toBe(401);
    expect(await User.countDocuments()).toBe(0);
  });

  it("fetches Google's keys again when a token uses a new key", async () => {
    const fetchMock = mockCerts();
    await google(idToken());
    const { privateKey: newKey, publicKey: newPublic } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    fetchMock.mockResolvedValue({
      ok: true,
      headers: { get: () => "max-age=19000" },
      json: async () => ({ keys: [jwk, { ...newPublic.export({ format: "jwk" }), kid: "key-2", alg: "RS256" }] }),
    });

    expect((await google(idToken({}, { kid: "key-2", key: newKey }))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refuses an inactive account and an email linked to another Google account", async () => {
    mockCerts();
    await createUser({ email: "meera@gmail.com", isActive: false });
    expect((await google(idToken())).status).toBe(401);

    await User.deleteMany({});
    await createUser({ email: "meera@gmail.com", googleId: "someone-else" });
    expect((await google(idToken())).status).toBe(409);
  });

  it("answers 502 when Google's keys cannot be fetched", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("offline"));
    expect((await google(idToken())).status).toBe(502);
  });

  it("does not hand out a token for a deactivated account through old tokens either", async () => {
    const { user } = await createUser();
    const token = generateToken(user);
    await User.updateOne({ _id: user._id }, { isActive: false });
    expect((await api().get("/api/auth/profile").set(bearer(token))).status).toBe(401);
  });
});
