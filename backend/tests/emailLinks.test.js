const { db, api, bearer, createUser } = require("./helpers");
const AuthToken = require("../src/models/AuthToken");
const User = require("../src/models/User");
const StoreSettings = require("../src/models/StoreSettings");
const mailer = require("../src/modules/email/mailer");

beforeAll(db.connect);
beforeEach(() => {
  mailer.outbox.length = 0;
});
afterEach(async () => {
  await db.clear();
  delete process.env.SMTP_URL;
  process.env.NODE_ENV = "test";
});
afterAll(db.disconnect);

/** The link in the last email to an address. */
const lastLink = (to) => {
  const email = [...mailer.outbox].reverse().find((item) => item.to === to);
  return email?.text.match(/https?:\/\/\S+\?token=([a-f0-9]{64})/);
};

/** Moves every link of a user back in time, as if `seconds` had passed. */
const age = (seconds) =>
  AuthToken.collection.updateMany({}, [
    { $set: { createdAt: { $subtract: ["$createdAt", seconds * 1000] } } },
  ]);

describe("forgot and reset password", () => {
  it("emails a reset link, and the link sets a new password once and signs in", async () => {
    const { user, token: oldToken } = await createUser({
      name: "Asha Rao",
      email: "asha@example.com",
    });

    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "ASHA@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      "If an account uses this email, we have sent it a link to reset the password.",
    );
    expect(res.body.data.devUrl).toMatch(
      /^http:\/\/localhost:5173\/reset-password\?token=[a-f0-9]{64}$/,
    );

    const [url, token] = lastLink("asha@example.com");
    expect(url).toBe(res.body.data.devUrl);
    expect(mailer.outbox.at(-1).subject).toBe(
      "Reset your Watch Strap Co. password",
    );
    expect(mailer.outbox.at(-1).html).toContain("Choose a new password");
    // Only the hash is stored.
    expect(await AuthToken.exists({ tokenHash: token })).toBeNull();

    const reset = await api()
      .post("/api/auth/reset-password")
      .send({ token, password: "BrandNew123" });
    expect(reset.status).toBe(200);
    expect(reset.body.data.user._id).toBe(String(user._id));
    expect(reset.body.data.user.emailVerifiedAt).toEqual(expect.any(String));

    expect(
      (
        await api()
          .post("/api/auth/login")
          .send({ email: "asha@example.com", password: "BrandNew123" })
      ).status,
    ).toBe(200);
    // Every other session ended.
    expect(
      (await api().get("/api/auth/profile").set(bearer(oldToken))).status,
    ).toBe(401);

    const again = await api()
      .post("/api/auth/reset-password")
      .send({ token, password: "Another123" });
    expect(again.status).toBe(400);
    expect(again.body.message).toBe(
      "This reset link has expired or was already used. Ask for a new one.",
    );
  });

  it("answers the same for an unknown email and sends nothing", async () => {
    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "nobody@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({});
    expect(mailer.outbox).toHaveLength(0);
  });

  it("refuses an expired link, and a newer link replaces the older one", async () => {
    await createUser({ email: "asha@example.com" });
    await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    const [, first] = lastLink("asha@example.com");

    await age(61);
    await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    const [, second] = lastLink("asha@example.com");
    expect(second).not.toBe(first);
    expect(
      (
        await api()
          .post("/api/auth/reset-password")
          .send({ token: first, password: "BrandNew123" })
      ).status,
    ).toBe(400);

    await AuthToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expect(
      (
        await api()
          .post("/api/auth/reset-password")
          .send({ token: second, password: "BrandNew123" })
      ).status,
    ).toBe(400);
  });

  it("quietly sends no second link within a minute", async () => {
    await createUser({ email: "asha@example.com" });
    await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({});
    expect(mailer.outbox).toHaveLength(1);
  });

  it("does not reset a deactivated account", async () => {
    await createUser({ email: "asha@example.com", isActive: false });
    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    expect(res.body.data).toEqual({});
    expect(mailer.outbox).toHaveLength(0);
  });

  it("validates the token and the new password", async () => {
    expect(
      (
        await api()
          .post("/api/auth/reset-password")
          .send({ token: "nope", password: "BrandNew123" })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .post("/api/auth/reset-password")
          .send({ token: "a".repeat(64), password: "short" })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .post("/api/auth/forgot-password")
          .send({ email: "not-an-email" })
      ).status,
    ).toBe(400);
  });

  it("never returns the link in production, where it is only emailed", async () => {
    await createUser({ email: "asha@example.com" });
    process.env.NODE_ENV = "production";
    // A different address from the mailer test below, so neither reuses the other's transport.
    process.env.SMTP_URL = "smtp://localhost:2526";
    const nodemailer = require("nodemailer");
    const sendMail = jest.fn().mockResolvedValue({});
    jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail });

    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({});
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "asha@example.com",
        subject: "Reset your Watch Strap Co. password",
      }),
    );
    expect(sendMail.mock.calls[0][0].text).toMatch(
      /\/reset-password\?token=[a-f0-9]{64}/,
    );
    jest.restoreAllMocks();
  });

  it("refuses politely in production when no email service is set up", async () => {
    process.env.NODE_ENV = "production";
    const res = await api()
      .post("/api/auth/forgot-password")
      .send({ email: "asha@example.com" });
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/Email is not set up/);
  });
});

describe("email verification", () => {
  it("sends no link while Store settings' confirmEmails is off (the default)", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({
        name: "Meera Iyer",
        email: "meera@example.com",
        password: "Password123",
      });
    expect(res.status).toBe(201);
    const changed = await api()
      .put("/api/auth/profile")
      .set(bearer(res.body.data.token))
      .send({
        email: "meera.iyer@example.com",
        currentPassword: "Password123",
      });
    expect(changed.status).toBe(200);
    expect(mailer.outbox).toHaveLength(0);
  });

  describe("with confirmEmails on", () => {
    beforeEach(() =>
      StoreSettings.create({ key: "store", confirmEmails: true }),
    );

    it("sends a link on sign-up and verifies the email with it", async () => {
      const res = await api()
        .post("/api/auth/register")
        .send({
          name: "Meera Iyer",
          email: "meera@example.com",
          password: "Password123",
        });
      expect(res.status).toBe(201);
      expect(res.body.data.user.emailVerifiedAt).toBeNull();
      expect(mailer.outbox.at(-1)).toMatchObject({
        to: "meera@example.com",
        subject: "Confirm your email for Watch Strap Co.",
      });

      const [url, token] = lastLink("meera@example.com");
      expect(url).toMatch(/\/verify-email\?token=/);
      const verified = await api()
        .post("/api/auth/verify-email")
        .send({ token });
      expect(verified.status).toBe(200);
      expect(verified.body.message).toBe("Email verified. Thank you!");
      expect(verified.body.data.user.emailVerifiedAt).toEqual(
        expect.any(String),
      );

      expect(
        (await api().post("/api/auth/verify-email").send({ token })).status,
      ).toBe(400);
    });

    it("resends a link to the signed-in account, with a wait between links", async () => {
      const { token } = await createUser({ email: "asha@example.com" });

      const first = await api()
        .post("/api/auth/verify-email/resend")
        .set(bearer(token));
      expect(first.status).toBe(200);
      expect(first.body.data.devUrl).toMatch(/\/verify-email\?token=/);

      const second = await api()
        .post("/api/auth/verify-email/resend")
        .set(bearer(token));
      expect(second.status).toBe(429);
      expect(second.body.message).toMatch(
        /^Please wait \d+ seconds before asking for another link$/,
      );

      await age(61);
      expect(
        (await api().post("/api/auth/verify-email/resend").set(bearer(token)))
          .status,
      ).toBe(200);
    });

    it("says when the email is already verified, or missing", async () => {
      const verified = await createUser({
        email: "asha@example.com",
        emailVerifiedAt: new Date(),
      });
      const res = await api()
        .post("/api/auth/verify-email/resend")
        .set(bearer(verified.token));
      expect(res.body.message).toBe("Your email is already verified");

      const phoneOnly = await User.create({
        name: "Phone Only",
        phone: "9000000001",
      });
      const { generateToken } = require("../src/utils/jwt");
      const none = await api()
        .post("/api/auth/verify-email/resend")
        .set(bearer(generateToken(phoneOnly)));
      expect(none.status).toBe(400);
    });

    it("asks again after the email changes, and an old link stops counting", async () => {
      const { token } = await createUser({
        email: "asha@example.com",
        emailVerifiedAt: new Date(),
      });
      await api().post("/api/auth/verify-email/resend").set(bearer(token));
      expect(mailer.outbox).toHaveLength(0); // already verified

      const changed = await api()
        .put("/api/auth/profile")
        .set(bearer(token))
        .send({
          email: "asha.rao@example.com",
          currentPassword: "Password123",
        });
      expect(changed.body.data.user.emailVerifiedAt).toBeNull();
      const [, link] = lastLink("asha.rao@example.com");

      // Change once more: the link for the previous address no longer counts.
      await AuthToken.updateMany({}, { usedAt: null });
      await User.updateOne(
        { email: "asha.rao@example.com" },
        { email: "asha.new@example.com" },
      );
      const res = await api()
        .post("/api/auth/verify-email")
        .send({ token: link });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        "This link is for an email your account no longer uses.",
      );
    });
  });
});

describe("mailer", () => {
  it("uses SMTP when SMTP_URL is set", async () => {
    process.env.SMTP_URL = "smtp://localhost:2525";
    const nodemailer = require("nodemailer");
    const sendMail = jest.fn().mockResolvedValue({});
    const spy = jest
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail });

    const result = await mailer.sendEmail({
      to: "a@example.com",
      subject: "Hi",
      text: "Hello",
    });
    expect(result).toEqual({ sent: true });
    expect(spy).toHaveBeenCalledWith("smtp://localhost:2525");
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "a@example.com",
        from: "Watch Strap Co. <no-reply@watchstrap.local>",
      }),
    );
    expect(mailer.outbox).toHaveLength(0);
    spy.mockRestore();
  });

  it("builds links on APP_URL, else the first CLIENT_URL", () => {
    process.env.CLIENT_URL = "https://shop.example.com/, http://localhost:5173";
    expect(mailer.appUrl("/reset-password")).toBe(
      "https://shop.example.com/reset-password",
    );
    process.env.APP_URL = "https://watchstrap.in";
    expect(mailer.appUrl("/x")).toBe("https://watchstrap.in/x");
    delete process.env.APP_URL;
    delete process.env.CLIENT_URL;
  });
});
