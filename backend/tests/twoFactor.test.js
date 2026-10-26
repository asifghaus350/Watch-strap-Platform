const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const User = require("../src/models/User");
const AuthToken = require("../src/models/AuthToken");
const { base32Encode, base32Decode, codeAt, currentStep } = require("../src/modules/auth/twoFactor.service");
const emailLinks = require("../src/modules/auth/emailLinks.service");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const PASSWORD = "Admin@12345";
const login = (email, password = PASSWORD) => api().post("/api/auth/login").send({ email, password });
const codeFor = (secret, offset = 0) => codeAt(base32Decode(secret), currentStep() + offset);

/** An admin with two-step sign-in on: returns the key and the recovery codes. */
const withTwoStep = async () => {
  const { user, token } = await createAdmin({ email: "owner@strap.house", password: PASSWORD });
  const setup = await api().post("/api/auth/2fa/setup").set(bearer(token));
  const secret = setup.body.data.secret.replace(/\s/g, "");
  const enabled = await api().post("/api/auth/2fa/enable").set(bearer(token)).send({ code: codeFor(secret) });
  return { user, token, secret, setup, enabled };
};

describe("two-step sign-in codes", () => {
  it("makes the RFC 6238 test code and reads base32 back", () => {
    // RFC 6238, SHA-1, T = 59 s (step 1): 94287082 -> last 6 digits.
    expect(codeAt(Buffer.from("12345678901234567890"), 1)).toBe("287082");
    const bytes = Buffer.from("watch strap co");
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
  });
});

describe("two-step sign-in for staff", () => {
  it("is set up with a key and a first code, and hands out ten recovery codes once", async () => {
    const { setup, enabled, token } = await withTwoStep();
    expect(setup.body.data.secret).toMatch(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/);
    expect(setup.body.data.otpauthUrl).toMatch(/^otpauth:\/\/totp\/Watch%20Strap%20Co\.%3Aowner%40strap\.house\?secret=[A-Z2-7]+&issuer=Watch%20Strap%20Co\./);
    expect(enabled.status).toBe(200);
    expect(enabled.body.data.recoveryCodes).toHaveLength(10);
    expect(enabled.body.data.recoveryCodes[0]).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/);

    const status = await api().get("/api/auth/2fa").set(bearer(token));
    expect(status.body.data).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });
    // The secret is stored encrypted and never leaves through the profile.
    const stored = await User.findOne({ email: "owner@strap.house" }).select("+twoFactor.secret +twoFactor.recoveryCodes").lean();
    expect(stored.twoFactor.secret).not.toContain(setup.body.data.secret.replace(/\s/g, ""));
    expect(stored.twoFactor.recoveryCodes[0]).toMatch(/^[0-9a-f]{64}$/);
    const profile = await api().get("/api/auth/profile").set(bearer(token));
    expect(profile.body.data.user.twoFactor).toEqual({ enabled: true });
  });

  it("asks for a code after the password; a code works once, a recovery code once", async () => {
    const { secret } = await withTwoStep();

    const first = await login("owner@strap.house");
    expect(first.body.message).toBe("Enter the 6-digit code from your authenticator app");
    expect(first.body.data).toEqual({ twoFactorRequired: true, challenge: expect.any(String) });
    // The challenge is not a session.
    expect((await api().get("/api/auth/profile").set(bearer(first.body.data.challenge))).status).toBe(401);

    expect((await api().post("/api/auth/login/2fa").send({ challenge: first.body.data.challenge, code: "000000" })).status).toBe(401);
    // The set-up code was already used; the next one is accepted.
    const reused = await api().post("/api/auth/login/2fa").send({ challenge: first.body.data.challenge, code: codeFor(secret) });
    expect(reused.status).toBe(401);
    const signedIn = await api().post("/api/auth/login/2fa").send({ challenge: first.body.data.challenge, code: codeFor(secret, 1) });
    expect(signedIn.status).toBe(200);
    expect((await api().get("/api/auth/profile").set(bearer(signedIn.body.data.token))).status).toBe(200);

    expect((await api().post("/api/auth/login/2fa").send({ challenge: "nonsense", code: "123456" })).body.message).toBe("This sign-in has expired. Please sign in again.");
  });

  it("lets a recovery code in once, and needs password and code to turn it off", async () => {
    const { enabled, token, secret } = await withTwoStep();
    const [recovery] = enabled.body.data.recoveryCodes;

    const challenge = (await login("owner@strap.house")).body.data.challenge;
    expect((await api().post("/api/auth/login/2fa").send({ challenge, code: recovery.toUpperCase() })).status).toBe(200);
    const again = (await login("owner@strap.house")).body.data.challenge;
    expect((await api().post("/api/auth/login/2fa").send({ challenge: again, code: recovery })).status).toBe(401);
    expect((await api().get("/api/auth/2fa").set(bearer(token))).body.data.recoveryCodesLeft).toBe(9);

    expect((await api().post("/api/auth/2fa/disable").set(bearer(token)).send({ password: "wrong", code: codeFor(secret, 1) })).body.message).toBe("The password is not right");
    const off = await api().post("/api/auth/2fa/disable").set(bearer(token)).send({ password: PASSWORD, code: codeFor(secret, 1) });
    expect(off.status).toBe(200);
    expect((await login("owner@strap.house")).body.data.token).toEqual(expect.any(String));
  });

  it("cannot be skipped through a password reset link", async () => {
    await withTwoStep();
    const { devUrl } = await emailLinks.forgotPassword({ email: "owner@strap.house" });
    const token = new URL(devUrl).searchParams.get("token");
    expect(await AuthToken.countDocuments()).toBe(1);
    const reset = await api().post("/api/auth/reset-password").send({ token, password: "Newpass@123" });
    expect(reset.status).toBe(200);
    expect(reset.body.data).toEqual({ twoFactorRequired: true, challenge: expect.any(String) });
  });

  it("is for staff accounts only", async () => {
    const { token } = await createUser();
    expect((await api().post("/api/auth/2fa/setup").set(bearer(token))).status).toBe(403);
  });
});
