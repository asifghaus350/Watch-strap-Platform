const { db, api, bearer, createUser, createAdmin } = require("./helpers");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const registerBody = {
  name: "Asha Rao",
  email: "Asha@Example.com",
  password: "Password123",
};

describe("POST /api/auth/register", () => {
  it("creates a customer, normalizes the email and never returns the password", async () => {
    const res = await api().post("/api/auth/register").send(registerBody);

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe("asha@example.com");
    expect(res.body.data.user.role).toBe("customer");
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  it("ignores a role sent by the client", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ ...registerBody, role: "admin" });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("customer");
  });

  it("rejects a duplicate email with 409", async () => {
    await api().post("/api/auth/register").send(registerBody);
    const res = await api().post("/api/auth/register").send(registerBody);

    expect(res.status).toBe(409);
  });

  it("rejects a short password with 400 and a field error", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ ...registerBody, password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([
      { field: "password", message: "Password must be at least 8 characters long" },
    ]);
  });
});

describe("POST /api/auth/login", () => {
  it("logs in with correct credentials", async () => {
    const { user } = await createUser();

    const res = await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: "Password123" });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  it("rejects a wrong password with 401", async () => {
    const { user } = await createUser();

    const res = await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: "WrongPassword" });

    expect(res.status).toBe(401);
  });

  it("rejects an inactive account with 401", async () => {
    const { user } = await createUser({ isActive: false });

    const res = await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: "Password123" });

    expect(res.status).toBe(401);
  });
});

describe("token checks", () => {
  it("rejects a missing, malformed or tampered token with 401", async () => {
    const { token } = await createUser();

    expect((await api().get("/api/auth/profile")).status).toBe(401);
    expect((await api().get("/api/auth/profile").set("Authorization", token)).status).toBe(401);
    expect((await api().get("/api/auth/profile").set(bearer(`${token}x`))).status).toBe(401);
  });

  it("invalidates old tokens after a password change", async () => {
    const { token } = await createUser();

    const change = await api()
      .put("/api/auth/change-password")
      .set(bearer(token))
      .send({ currentPassword: "Password123", newPassword: "NewPassword456" });

    expect(change.status).toBe(200);
    expect((await api().get("/api/auth/profile").set(bearer(token))).status).toBe(401);
    expect(
      (await api().get("/api/auth/profile").set(bearer(change.body.data.token))).status
    ).toBe(200);
  });

  it("invalidates a user's token as soon as an admin deactivates them", async () => {
    const { token: adminToken } = await createAdmin();
    const { user, token } = await createUser();

    const res = await api()
      .patch(`/api/users/${user._id}/status`)
      .set(bearer(adminToken))
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect((await api().get("/api/auth/profile").set(bearer(token))).status).toBe(401);
  });
});

describe("PUT /api/auth/profile", () => {
  it("updates only the fields sent", async () => {
    const { token } = await createUser();

    const res = await api()
      .put("/api/auth/profile")
      .set(bearer(token))
      .send({ name: "New Name", role: "admin" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe("New Name");
    expect(res.body.data.user.role).toBe("customer");
  });
});
