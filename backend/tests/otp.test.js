const { db, api, bearer, createUser } = require("./helpers");
const OtpCode = require("../src/models/OtpCode");
const User = require("../src/models/User");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const PHONE = "9845012345";

const askCode = (phone = PHONE) => api().post("/api/auth/otp/request").send({ phone });
const verify = (body) => api().post("/api/auth/otp/verify").send({ phone: PHONE, ...body });

/** Moves the latest code's send time back, as if `seconds` had passed. */
const age = (seconds) =>
  OtpCode.collection.updateMany({ phone: PHONE }, [
    { $set: { createdAt: { $subtract: ["$createdAt", seconds * 1000] } } },
  ]);

describe("POST /api/auth/otp/request", () => {
  it("sends a code, stores only its hash and returns the code in tests", async () => {
    const res = await askCode("+91 98450-12345");

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(`We sent a 6-digit code to +91 ${PHONE}`);
    expect(res.body.data).toMatchObject({ phone: PHONE, expiresIn: 300, resendIn: 30 });
    expect(res.body.data.devCode).toMatch(/^\d{6}$/);

    const stored = await OtpCode.findOne({ phone: PHONE }).lean();
    expect(stored.codeHash).not.toContain(res.body.data.devCode);
    expect(stored.codeHash).toHaveLength(64);
  });

  describe("with MSG91 (D46)", () => {
    beforeEach(() => Object.assign(process.env, { SMS_PROVIDER: "msg91", MSG91_AUTH_KEY: "key", MSG91_TEMPLATE_OTP: "otp_template" }));
    afterEach(() => {
      for (const name of ["SMS_PROVIDER", "MSG91_AUTH_KEY", "MSG91_TEMPLATE_OTP"]) delete process.env[name];
      jest.restoreAllMocks();
    });

    it("sends the code through the OTP flow template", async () => {
      const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, json: async () => ({ type: "success", request_id: "r1" }) });

      const res = await askCode();

      expect(res.status).toBe(200);
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe("https://control.msg91.com/api/v5/flow");
      expect(JSON.parse(options.body)).toEqual({
        template_id: "otp_template",
        short_url: "0",
        recipients: [{ mobiles: `91${PHONE}`, var1: res.body.data.devCode }],
      });
    });

    it("answers 502 when MSG91 refuses, and the unsent code does not block a retry", async () => {
      jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 401, json: async () => ({ type: "error", message: "Bad key" }) });

      expect((await askCode()).status).toBe(502);
      expect(await OtpCode.countDocuments({ phone: PHONE })).toBe(0);

      jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, json: async () => ({ type: "success" }) });
      expect((await askCode()).status).toBe(200);
    });
  });

  it("rejects a number that is not a 10-digit Indian mobile", async () => {
    for (const phone of ["12345", "5845012345", "98450123456", ""]) {
      const res = await askCode(phone);
      expect(res.status).toBe(400);
    }
  });

  it("asks to wait before sending another code to the same number", async () => {
    await askCode();
    const res = await askCode();

    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/^Please wait \d+ seconds before asking for a new code$/);
  });

  it("allows a new code after the wait, up to five an hour", async () => {
    for (let sent = 0; sent < 5; sent += 1) {
      expect((await askCode()).status).toBe(200);
      await age(31);
    }

    const res = await askCode();
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/Too many codes asked for this number/);
  });
});

describe("POST /api/auth/otp/verify", () => {
  it("asks a new number for a name first, then creates a customer with the same code", async () => {
    const { devCode } = (await askCode()).body.data;

    const first = await verify({ code: devCode });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ needsName: true });
    expect(await User.countDocuments()).toBe(0);

    const res = await verify({ code: devCode, name: "Meera Iyer" });
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Account created successfully");
    expect(res.body.data.created).toBe(true);
    expect(res.body.data.user).toMatchObject({ name: "Meera Iyer", phone: PHONE, role: "customer" });
    expect(res.body.data.user.email).toBeUndefined();
    expect(res.body.data.user.phoneVerifiedAt).toEqual(expect.any(String));

    const profile = await api().get("/api/auth/profile").set(bearer(res.body.data.token));
    expect(profile.status).toBe(200);
    expect(profile.body.data.user.phone).toBe(PHONE);
  });

  it("signs in an existing account by its number and ignores a name sent", async () => {
    const { user } = await createUser({ name: "Asha Rao", phone: PHONE, phoneVerifiedAt: new Date() });
    const { devCode } = (await askCode()).body.data;

    const res = await verify({ code: devCode, name: "Someone Else" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Login successful");
    expect(res.body.data.created).toBe(false);
    expect(res.body.data.user._id).toBe(String(user._id));
    expect(res.body.data.user.name).toBe("Asha Rao");
    expect(await User.countDocuments()).toBe(1);
  });

  it("uses a code only once", async () => {
    await createUser({ phone: PHONE, phoneVerifiedAt: new Date() });
    const { devCode } = (await askCode()).body.data;

    expect((await verify({ code: devCode })).status).toBe(200);
    const again = await verify({ code: devCode });
    expect(again.status).toBe(400);
    expect(again.body.message).toBe("This code has expired. Ask for a new one.");
  });

  it("counts wrong codes and locks the code after five", async () => {
    const { devCode } = (await askCode()).body.data;
    const wrong = devCode === "000000" ? "111111" : "000000";

    const first = await verify({ code: wrong });
    expect(first.status).toBe(400);
    expect(first.body.message).toBe("That code is not right. 4 tries left.");

    for (let tries = 2; tries <= 5; tries += 1) await verify({ code: wrong });

    const locked = await verify({ code: devCode });
    expect(locked.status).toBe(429);
    expect(locked.body.message).toBe("Too many wrong tries. Ask for a new code.");
  });

  it("refuses an expired code", async () => {
    const { devCode } = (await askCode()).body.data;
    await OtpCode.updateMany({ phone: PHONE }, { expiresAt: new Date(Date.now() - 1000) });

    const res = await verify({ code: devCode, name: "Meera Iyer" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("This code has expired. Ask for a new one.");
  });

  it("only accepts the latest code sent", async () => {
    const old = (await askCode()).body.data.devCode;
    await age(31);
    const latest = (await askCode()).body.data.devCode;

    if (old !== latest) expect((await verify({ code: old, name: "Meera Iyer" })).status).toBe(400);
    expect((await verify({ code: latest, name: "Meera Iyer" })).status).toBe(201);
  });

  it("never signs in to an account whose number was only typed into its profile", async () => {
    const { user, token } = await createUser({ name: "Asha Rao", email: "asha@example.com" });
    const added = await api().put("/api/auth/profile").set(bearer(token)).send({ phone: "+91 98450-12345" });
    expect(added.status).toBe(200);
    expect(added.body.data.user).toMatchObject({ phone: PHONE, phoneVerifiedAt: null });

    const { devCode } = (await askCode()).body.data;
    expect((await verify({ code: devCode })).body.data).toEqual({ needsName: true });
    const res = await verify({ code: devCode, name: "Meera Iyer" });

    expect(res.status).toBe(201);
    expect(res.body.data.user._id).not.toBe(String(user._id));
    expect(res.body.data.user.phoneVerifiedAt).toEqual(expect.any(String));
    expect((await User.findById(user._id).lean()).phone).toBeUndefined();
  });

  it("lets an email account add, change or remove a mobile number, but not take one in use", async () => {
    await createUser({ phone: "9000000009", phoneVerifiedAt: new Date() });
    const { token } = await createUser({ email: "asha@example.com" });
    const put = (phone) => api().put("/api/auth/profile").set(bearer(token)).send({ phone });

    expect((await put("12345")).status).toBe(400);
    const taken = await put("9000000009");
    expect(taken.status).toBe(409);
    expect(taken.body.message).toBe("This mobile number is already on another account");
    expect((await put("9845012345")).body.data.user.phone).toBe("9845012345");
    expect((await put("")).body.data.user.phone).toBeUndefined();

    const phoneOnly = await User.create({ name: "Phone Only", phone: "9000000008", phoneVerifiedAt: new Date() });
    const { generateToken } = require("../src/utils/jwt");
    const own = await api().put("/api/auth/profile").set(bearer(generateToken(phoneOnly))).send({ phone: "9000000007" });
    expect(own.status).toBe(400);
    expect(own.body.message).toBe("You sign in with this number, so it cannot be changed here");
  });

  it("refuses an inactive account", async () => {
    await createUser({ phone: PHONE, phoneVerifiedAt: new Date(), isActive: false });
    const { devCode } = (await askCode()).body.data;

    const res = await verify({ code: devCode });
    expect(res.status).toBe(401);
  });

  it("validates the code and the name", async () => {
    await askCode();
    expect((await verify({ code: "12ab56" })).status).toBe(400);
    expect((await verify({ code: "123456", name: "A" })).status).toBe(400);
  });
});

describe("accounts with a mobile number", () => {
  it("lets many phone-only accounts exist next to email accounts", async () => {
    await User.create({ name: "One Phone", phone: "9000000001" });
    await User.create({ name: "Two Phone", phone: "9000000002" });
    await createUser();

    expect(await User.countDocuments()).toBe(3);
    await expect(User.create({ name: "Copy", phone: "9000000001" })).rejects.toThrow(/duplicate key/);
  });

  it("still requires an email and a password for an account without a phone", async () => {
    await expect(User.create({ name: "No Contact" })).rejects.toThrow(/Email is required/);
  });

  it("cannot sign in with an email password when the account has none", async () => {
    await User.create({ name: "Phone Only", phone: "9000000003", email: "phone@example.com" });

    const res = await api().post("/api/auth/login").send({ email: "phone@example.com", password: "Password123" });
    expect(res.status).toBe(401);
  });

  it("lets a phone-only account set a first password without a current one", async () => {
    const user = await User.create({ name: "Phone Only", phone: "9000000004" });
    const { generateToken } = require("../src/utils/jwt");

    const res = await api()
      .put("/api/auth/change-password")
      .set(bearer(generateToken(user)))
      .send({ newPassword: "NewPassword123" });

    expect(res.status).toBe(200);
  });

  it("can be found by mobile number in the admin customer search", async () => {
    await User.create({ name: "Phone Only", phone: "9000000005" });
    const admin = await createUser({ role: "admin" });

    const res = await api().get("/api/users?search=900000").set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((user) => user.phone)).toEqual(["9000000005"]);
  });
});
