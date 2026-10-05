const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const User = require("../src/models/User");
const storeDefaults = require("../src/config/storeDefaults");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

describe("GET /api/users", () => {
  it("lists users newest first with order count and spend, searchable and filterable", async () => {
    const { tan } = await seedShop();
    const { token, setStatus } = await admin();
    const buyer = await shopper([[tan, 2]]);
    await User.updateOne({ _id: buyer.user._id }, { name: "Asha Rao", email: "asha.rao@example.com" });
    const first = (await buyer.placeOrder()).body.data;
    await api().post("/api/cart/items").set(bearer(buyer.token)).send({ variantId: tan._id });
    const second = (await buyer.placeOrder()).body.data;
    await setStatus(second._id, "cancelled"); // not counted in spend
    await createUser({ name: "Rahul Mehta", isActive: false });

    const list = (query = "") => api().get(`/api/users${query}`).set(bearer(token));

    const all = await list();
    expect(all.status).toBe(200);
    expect(all.body.meta.total).toBe(3);
    const asha = all.body.data.find((user) => user.email === "asha.rao@example.com");
    expect(asha).toMatchObject({ orderCount: 2, totalSpent: first.total, role: "customer", isActive: true });
    expect(asha.password).toBeUndefined();
    expect(first.total).toBe(199800 + storeDefaults.shippingFee);

    expect((await list("?search=ASHA")).body.data.map((user) => user.name)).toEqual(["Asha Rao"]);
    expect((await list("?role=admin")).body.data).toHaveLength(1);
    expect((await list("?isActive=false")).body.data.map((user) => user.name)).toEqual(["Rahul Mehta"]);
    expect((await list("?role=owner")).status).toBe(400);
  });

  it("is for admins only", async () => {
    const customer = await createUser();
    expect((await api().get("/api/users").set(bearer(customer.token))).status).toBe(403);
  });
});

describe("POST /api/users", () => {
  it("creates a customer or an admin who can then sign in", async () => {
    const { token } = await createAdmin();

    const res = await api()
      .post("/api/users")
      .set(bearer(token))
      .send({ name: "New Staff", email: "Staff@Example.com", password: "Staff@12345", role: "admin" });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email: "staff@example.com", role: "admin", orderCount: 0 });
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();

    const login = await api().post("/api/auth/login").send({ email: "staff@example.com", password: "Staff@12345" });
    expect(login.status).toBe(200);

    const duplicate = await api()
      .post("/api/users")
      .set(bearer(token))
      .send({ name: "Again", email: "staff@example.com", password: "Staff@12345", role: "customer" });
    expect(duplicate.status).toBe(409);

    const bad = await api().post("/api/users").set(bearer(token)).send({ name: "X", email: "nope", password: "short" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((error) => error.field).sort()).toEqual(["email", "name", "password", "role"]);
  });
});

describe("PUT /api/users/:id", () => {
  it("changes name and role, and takes effect on the next request", async () => {
    const { token } = await createAdmin();
    const customer = await createUser();

    const res = await api().put(`/api/users/${customer.user._id}`).set(bearer(token)).send({ name: "Promoted", role: "admin", email: "x@y.z" });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ name: "Promoted", role: "admin", email: customer.user.email });
    // The same token now opens admin routes: the role is read on every request.
    expect((await api().get("/api/users").set(bearer(customer.token))).status).toBe(200);
  });

  it("stops an admin removing their own admin role or deactivating themselves", async () => {
    const { user, token } = await createAdmin();

    const demote = await api().put(`/api/users/${user._id}`).set(bearer(token)).send({ role: "customer" });
    expect(demote.status).toBe(400);
    expect(demote.body.message).toBe("You cannot remove your own admin role");

    const deactivate = await api().patch(`/api/users/${user._id}/status`).set(bearer(token)).send({ isActive: false });
    expect(deactivate.status).toBe(400);

    expect((await api().put(`/api/users/${user._id}`).set(bearer(token)).send({ name: "Store Owner" })).status).toBe(200);
  });
});

describe("customer orders for the admin", () => {
  it("filters the admin order list by customer", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    const a = await shopper([[tan, 1]]);
    const b = await shopper([[tan, 1]]);
    const orderA = (await a.placeOrder()).body.data;
    await b.placeOrder();

    const res = await api().get(`/api/orders?userId=${a.user._id}`).set(bearer(token));

    expect(res.body.data.map((order) => order._id)).toEqual([orderA._id]);
    expect((await api().get("/api/orders?userId=nope").set(bearer(token))).status).toBe(400);
  });
});
