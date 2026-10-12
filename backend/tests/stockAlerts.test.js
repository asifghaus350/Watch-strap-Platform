const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const ProductVariant = require("../src/models/ProductVariant");
const StockAlert = require("../src/models/StockAlert");
const User = require("../src/models/User");
const mailer = require("../src/modules/email/mailer");
const { settleAlerts } = require("../src/modules/stockAlerts/stockAlerts.service");

beforeAll(db.connect);
let shop;
beforeEach(async () => {
  await settleAlerts();
  await db.clear();
  mailer.outbox.length = 0;
  shop = await seedShop();
  // The tan variant is sold out.
  await ProductVariant.updateOne({ _id: shop.tan._id }, { stock: 0 });
});
afterAll(async () => {
  await settleAlerts();
  await db.disconnect();
});

const ask = (body, token) => {
  const request = api().post("/api/stock-alerts").send(body);
  return token ? request.set(bearer(token)) : request;
};

const restock = async (variantId, change = 5) => {
  const admin = await createAdmin();
  const res = await api().post("/api/inventory/adjust").set(bearer(admin.token)).send({ variantId, change, reason: "New delivery" });
  expect(res.status).toBe(201);
  await settleAlerts();
};

describe("back-in-stock alerts", () => {
  it("takes a guest's email once and emails it when the strap is back", async () => {
    const first = await ask({ variantId: shop.tan._id, email: "Reader@Example.com" });
    expect(first.status).toBe(201);
    expect(first.body.message).toBe("We will email reader@example.com when it is back in stock");
    expect((await ask({ variantId: shop.tan._id, email: "reader@example.com" })).status).toBe(200);
    expect(await StockAlert.countDocuments()).toBe(1);

    await restock(shop.tan._id);

    const email = mailer.outbox.at(-1);
    expect(email).toMatchObject({ to: "reader@example.com", subject: "Back in stock: Classic Tan · 20mm" });
    expect(email.text).toContain(`/products/classic-tan?variant=${shop.tan._id}`);
    expect(await StockAlert.findOne().lean()).toMatchObject({ status: "sent", notifiedAt: expect.any(Date) });

    // Only once: another delivery sends nothing more.
    await restock(shop.tan._id);
    expect(mailer.outbox).toHaveLength(1);
  });

  it("uses a signed-in customer's email and lists and removes their alerts", async () => {
    const { token } = await createUser({ email: "asha@example.com" });
    const created = await ask({ variantId: shop.tan._id }, token);
    expect(created.body.data.email).toBe("asha@example.com");

    const mine = await api().get("/api/stock-alerts/mine").set(bearer(token));
    expect(mine.body.data).toEqual([
      expect.objectContaining({ status: "waiting", variant: expect.objectContaining({ name: "Classic Tan · 20mm", inStock: false }), product: { name: "Classic Tan", slug: "classic-tan" } }),
    ]);

    const other = await createUser();
    expect((await api().delete(`/api/stock-alerts/${created.body.data._id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().delete(`/api/stock-alerts/${created.body.data._id}`).set(bearer(token))).status).toBe(200);

    await restock(shop.tan._id);
    expect(mailer.outbox).toHaveLength(0);
  });

  it("asks a mobile-only customer or a guest for an email, and refuses straps in stock", async () => {
    const phoneOnly = await User.create({ name: "Phone Only", phone: "9000000001" });
    const { generateToken } = require("../src/utils/jwt");
    const noEmail = await ask({ variantId: shop.tan._id }, generateToken(phoneOnly));
    expect(noEmail.status).toBe(400);
    expect(noEmail.body.message).toBe("Enter the email to tell you on");
    expect((await ask({ variantId: shop.tan._id })).status).toBe(400);

    const inStock = await ask({ variantId: shop.black._id, email: "a@example.com" });
    expect(inStock.status).toBe(400);
    expect(inStock.body.message).toBe("This strap is in stock. You can order it now.");

    expect((await ask({ variantId: shop.tan._id, email: "nope" })).status).toBe(400);
  });

  it("sends nothing when stock only goes up from a non-zero level", async () => {
    await ask({ variantId: shop.tan._id, email: "a@example.com" });
    await ProductVariant.updateOne({ _id: shop.tan._id }, { stock: 2 });
    await restock(shop.tan._id, 3);
    expect(mailer.outbox).toHaveLength(0);
  });

  it("shows admins how many customers wait for each variant", async () => {
    await ask({ variantId: shop.tan._id, email: "a@example.com" });
    await ask({ variantId: shop.tan._id, email: "b@example.com" });
    const admin = await createAdmin();

    const res = await api().get("/api/inventory?outOfStock=true").set(bearer(admin.token));
    expect(res.body.data).toEqual([expect.objectContaining({ sku: "CT-TAN", waitingAlerts: 2 })]);
  });

  it("notifies when a cancelled order puts stock back", async () => {
    await ask({ variantId: shop.tan._id, email: "a@example.com" });
    const { restoreForOrder } = require("../src/modules/inventory/inventory.service");
    await restoreForOrder({ variantId: shop.tan._id, quantity: 1, type: "cancellation", orderId: shop.product._id }, () => {});
    await settleAlerts();
    expect(mailer.outbox.map((email) => email.to)).toEqual(["a@example.com"]);
  });
});
