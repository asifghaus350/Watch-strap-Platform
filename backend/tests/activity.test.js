const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

/** Entries are written just after the response, so give them a moment. */
const logged = async (count = 1) => {
  for (let tries = 0; tries < 40; tries += 1) {
    const entries = await ActivityLog.find().sort({ createdAt: 1, _id: 1 }).lean();
    if (entries.length >= count) return entries;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return ActivityLog.find().sort({ createdAt: 1, _id: 1 }).lean();
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

describe("activity log", () => {
  // Entries are written after the response, so the previous test can still be
  // logging; let it finish, then start from an empty log.
  beforeEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await ActivityLog.deleteMany({});
  });

  it("records who created what", async () => {
    const { user, token } = await createAdmin({ name: "Priya Sharma" });

    await api()
      .post("/api/coupons")
      .set(bearer(token))
      .send({ code: "monsoon20", discountType: "percentage", discountValue: 20 });

    const [entry] = await logged();
    expect(entry).toMatchObject({
      actorName: "Priya Sharma",
      action: "coupon.create",
      entityType: "coupon",
      entityLabel: "MONSOON20",
      summary: "Created coupon MONSOON20",
    });
    expect(String(entry.actorId)).toBe(String(user._id));
  });

  it("records order status changes, stock changes and deactivations in words", async () => {
    const { tan } = await seedShop();
    const customer = await shopper([[tan, 1]]);
    const order = (await customer.placeOrder()).body.data;
    const { token } = await createAdmin();

    await api().patch(`/api/orders/${order._id}/status`).set(bearer(token)).send({ status: "confirmed" });
    await api().post("/api/inventory/adjust").set(bearer(token)).send({ variantId: tan._id, change: 12, reason: "Supplier delivery" });
    await api().patch(`/api/product-variants/${tan._id}/status`).set(bearer(token)).send({ isActive: false });

    const entries = await logged(3);
    expect(entries.map((entry) => entry.summary)).toEqual([
      `Moved order ${order.orderNumber} to confirmed`,
      "Changed stock of CT-TAN by +12 (Supplier delivery)",
      "Deactivated variant CT-TAN",
    ]);
    expect(entries[1].details).toMatchObject({ change: 12, previousStock: 4, newStock: 16 });
    expect(String(entries[0].entityId)).toBe(order._id);
  });

  it("never stores field values, so passwords stay out of the log", async () => {
    const { token } = await createAdmin();

    const changed = await api()
      .put("/api/auth/change-password")
      .set(bearer(token))
      .send({ currentPassword: "Password123", newPassword: "Brand-new-secret-9" });
    // Changing the password signs out old tokens; carry on with the new one.
    await api().put("/api/settings").set(bearer(changed.body.data.token)).send({ storeName: "Strap House", shippingFee: 4900 });

    const entries = await logged(2);
    expect(entries.map((entry) => entry.summary)).toEqual(["Changed their password", "Updated store settings"]);
    expect(entries[1].details).toEqual({ fields: ["storeName", "shippingFee"] });

    // Saving the same values again names no fields.
    await api().put("/api/settings").set(bearer(changed.body.data.token)).send({ storeName: "Strap House", shippingFee: 4900, tagline: "Handcrafted straps, matched to your watch." });
    const [, , third] = await logged(3);
    expect(third).toMatchObject({ summary: "Saved store settings (no changes)", details: { fields: [] } });
    const raw = JSON.stringify(entries);
    expect(raw).not.toContain("Brand-new-secret-9");
    expect(raw).not.toContain("Password123");
  });

  it("ignores customers, failed requests and reads", async () => {
    const { tan } = await seedShop();
    const { token: customer } = await createUser();
    const { token } = await createAdmin();

    await api().post("/api/cart/items").set(bearer(customer)).send({ variantId: tan._id, quantity: 1 });
    await api().post("/api/coupons").set(bearer(token)).send({ code: "x" }); // 400
    await api().get("/api/coupons").set(bearer(token));
    await settle();

    expect(await ActivityLog.countDocuments()).toBe(0);
  });

  it("lists entries newest first with filters, for admins only", async () => {
    const { token } = await createAdmin();
    const { token: customer } = await createUser();
    for (const code of ["ONE", "TWO", "THREE"]) {
      await api().post("/api/coupons").set(bearer(token)).send({ code, discountType: "fixed", discountValue: 10000 });
    }
    await api().put("/api/settings").set(bearer(token)).send({ newArrivalDays: 14 });
    await logged(4);

    const all = await api().get("/api/admin/activity?limit=2").set(bearer(token));
    expect(all.status).toBe(200);
    expect(all.body.meta).toMatchObject({ page: 1, limit: 2, total: 4, totalPages: 2 });
    expect(all.body.data[0].summary).toBe("Updated store settings");
    expect(all.body.meta.entityTypes).toContain("coupon");

    const coupons = await api().get("/api/admin/activity?entityType=coupon&search=two").set(bearer(token));
    expect(coupons.body.data.map((entry) => entry.summary)).toEqual(["Created coupon TWO"]);

    expect((await api().get("/api/admin/activity?entityType=nope").set(bearer(token))).status).toBe(400);
    expect((await api().get("/api/admin/activity").set(bearer(customer))).status).toBe(403);
  });
});
