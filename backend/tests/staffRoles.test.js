const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const ActivityLog = require("../src/models/ActivityLog");
const { ACCESS } = require("../src/constants/permissions");

beforeAll(db.connectReplSet);
afterEach(db.clear);
afterAll(db.disconnect);

const ID = "64b7f0c2a1b2c3d4e5f60718";

/** Store-wide routes and the area each belongs to ("admin": the owner only). */
const ROUTES = [
  ["get", "/api/admin/dashboard", "dashboard"],
  ["get", "/api/admin/reports/sales", "admin"],
  ["get", "/api/admin/activity", "admin"],
  ["get", "/api/admin/exports/customers", "admin"],
  ["get", "/api/admin/exports/inventory", "inventory"],
  ["get", "/api/admin/exports/subscribers", "admin"],
  ["get", "/api/admin/exports/promotion-usage", "admin"],
  ["get", "/api/users", "customers"],
  ["get", `/api/users/${ID}`, "customers"],
  ["post", "/api/users", "admin"],
  ["put", `/api/users/${ID}`, "admin"],
  ["patch", `/api/users/${ID}/status`, "admin"],
  ["get", "/api/inventory", "inventory"],
  ["post", "/api/inventory/adjust", "inventory"],
  ["patch", `/api/orders/${ID}/status`, "orders"], // support may only cancel (below)
  ["post", `/api/orders/${ID}/whatsapp/placed/resend`, "orders"],
  ["post", "/api/products", "catalog"],
  ["put", `/api/products/${ID}`, "catalog"],
  ["post", "/api/product-variants", "catalog"],
  ["post", "/api/categories", "catalog"],
  ["post", "/api/watch-brands", "catalog"],
  ["get", "/api/compatibility/mappings", "catalog"],
  ["post", "/api/uploads", "catalog"],
  ["get", "/api/reviews", "reviews"],
  ["patch", `/api/reviews/${ID}/status`, "reviews"],
  ["get", "/api/support", "community"],
  ["post", `/api/support/${ID}/replies`, "community"],
  ["get", "/api/gallery/manage", "community"],
  ["get", "/api/coupons", "admin"],
  ["get", "/api/promotions", "admin"],
  ["put", "/api/settings", "admin"],
  ["post", "/api/pages", "admin"],
  ["get", "/api/newsletter/subscribers", "admin"],
];

const allowed = (role, area) => area !== "admin" && ACCESS[area].includes(role);

describe("staff roles (D45)", () => {
  it.each(["operations", "support"])("%s staff reach their areas and nothing else", async (role) => {
    const { token } = await createUser({ role });
    const refused = [];
    const wronglyRefused = [];

    for (const [method, path, area] of ROUTES) {
      const res = await api()[method](path).set(bearer(token)).send({});
      if (allowed(role, area) && res.status === 403) wronglyRefused.push(`${method} ${path}`);
      if (!allowed(role, area) && res.status !== 403) refused.push(`${method} ${path} → ${res.status}`);
    }

    expect(wronglyRefused).toEqual([]);
    expect(refused).toEqual([]);
  });

  it("lets operations move an order along, and support cancel it but not ship it", async () => {
    const { tan } = await seedShop();
    const order = (await (await shopper([[tan, 1]])).placeOrder()).body.data;
    const ops = await createUser({ role: "operations" });
    const support = await createUser({ role: "support" });

    const asSupport = await api().get(`/api/orders/${order._id}`).set(bearer(support.token));
    expect(asSupport.status).toBe(200);
    expect(asSupport.body.data.actions).toEqual({ nextStatuses: ["cancelled"], canCancel: true, canPay: false, canRequestReturn: false });
    expect(asSupport.body.data.userId).toMatchObject({ name: "Test User" }); // the staff view

    const asOps = await api().get(`/api/orders/${order._id}`).set(bearer(ops.token));
    expect(asOps.body.data.actions.nextStatuses).toEqual(["confirmed", "cancelled"]);
    const confirmed = await api().patch(`/api/orders/${order._id}/status`).set(bearer(ops.token)).send({ status: "confirmed" });
    expect(confirmed.body.data.orderStatus).toBe("confirmed");

    // Support: the panel's "Cancel order" (status cancelled) works, moving it along does not.
    expect((await api().patch(`/api/orders/${order._id}/status`).set(bearer(support.token)).send({ status: "processing" })).status).toBe(403);
    const byStatus = await api().patch(`/api/orders/${order._id}/status`).set(bearer(support.token)).send({ status: "cancelled", note: "Asked by phone" });
    expect(byStatus.body.data.orderStatus).toBe("cancelled");

    // The cancel route works for staff too, as the store.
    const second = (await (await shopper([[tan, 1]])).placeOrder()).body.data;
    const cancelled = await api().patch(`/api/orders/${second._id}/cancel`).set(bearer(support.token)).send({ reason: "Customer called" });
    expect(cancelled.body.data.orderStatus).toBe("cancelled");
    expect(cancelled.body.data.statusHistory.at(-1).note).toBe("Cancelled by the store: Customer called");

    // Both see every order, like an admin.
    expect((await api().get("/api/orders").set(bearer(support.token))).body.data).toHaveLength(2);
  });

  it("lets only an admin create staff, and lists staff together", async () => {
    const admin = await createAdmin();
    const created = await api()
      .post("/api/users")
      .set(bearer(admin.token))
      .send({ name: "Neha Singh", email: "neha@watchstrap.local", password: "Staff@12345", role: "support" });
    expect(created.status).toBe(201);
    expect(created.body.data.user.role).toBe("support");
    await createUser({ role: "operations" });
    await createUser();

    const staff = await api().get("/api/users").query({ role: "staff" }).set(bearer(admin.token));
    expect(staff.body.data.map((user) => user.role).sort()).toEqual(["admin", "operations", "support"]);

    const login = await api().post("/api/auth/login").send({ email: "neha@watchstrap.local", password: "Staff@12345" });
    expect(login.body.data.user.role).toBe("support");

    const support = await createUser({ role: "support" });
    const promote = await api().put(`/api/users/${created.body.data.user._id}`).set(bearer(support.token)).send({ role: "admin" });
    expect(promote.status).toBe(403);
  });

  it("logs what staff change, and shows them inactive records", async () => {
    const { tan } = await seedShop();
    const { user, token } = await createUser({ role: "operations", name: "Ravi Kumar" });

    await api().post("/api/inventory/adjust").set(bearer(token)).send({ variantId: tan._id, change: 5, reason: "Supplier delivery" });
    let entries = [];
    for (let tries = 0; tries < 40 && !entries.length; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      entries = await ActivityLog.find().lean();
    }
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actorName: "Ravi Kumar" });
    expect(String(entries[0].actorId)).toBe(String(user._id));

    const products = await api().get("/api/products").query({ includeInactive: true }).set(bearer(token));
    expect(products.status).toBe(200);
  });
});
