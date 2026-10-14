const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const AppError = require("../src/errors/AppError");
const ActivityLog = require("../src/models/ActivityLog");
const Category = require("../src/models/Category");
const Counter = require("../src/models/Counter");
const LugWidth = require("../src/models/LugWidth");
const Order = require("../src/models/Order");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const Promotion = require("../src/models/Promotion");
const inventoryService = require("../src/modules/inventory/inventory.service");
const { repairData } = require("../seed/dataRepair");

// A replica set, like MongoDB Atlas: checkout runs in a real transaction.
beforeAll(db.connectReplSet);
afterEach(async () => {
  jest.restoreAllMocks();
  await db.clear();
});
afterAll(db.disconnect);

const offer = (fields) => Promotion.create({ name: "Pair", title: "Second strap half price", type: "second_item_discount", percentOff: 50, ...fields });
const offersIn = async (token) => (await api().get("/api/cart").set(bearer(token))).body.data.summary.promotions.map((item) => item.title);

describe("promotion limits (C29)", () => {
  it("stops an offer once it was used as often as allowed, and a cancellation gives the use back", async () => {
    const shop = await seedShop();
    const promotion = await offer({ usageLimit: 1 });
    const first = await shopper([[shop.tan, 1], [shop.black, 1]]);
    const placed = await first.placeOrder();
    expect(placed.status).toBe(201);
    expect((await Promotion.findById(promotion._id).lean()).usedCount).toBe(1);

    const second = await shopper([[shop.tan, 1], [shop.black, 1]]);
    expect(await offersIn(second.token)).toEqual([]);
    expect((await api().get("/api/promotions/live")).body.data).toEqual([]);

    await api().patch(`/api/orders/${placed.body.data._id}/cancel`).set(bearer(first.token)).send({});
    expect((await Promotion.findById(promotion._id).lean()).usedCount).toBe(0);
    expect(await offersIn(second.token)).toEqual(["Second strap half price"]);
  });

  it("lets each customer use an offer only as often as allowed", async () => {
    const shop = await seedShop();
    await offer({ perCustomerLimit: 1 });
    const asha = await shopper([[shop.tan, 1], [shop.black, 1]]);
    expect((await asha.placeOrder()).status).toBe(201);

    await api().post("/api/cart/items").set(bearer(asha.token)).send({ variantId: shop.tan._id, quantity: 2 });
    expect(await offersIn(asha.token)).toEqual([]);

    const rahul = await shopper([[shop.tan, 1], [shop.black, 1]]);
    expect(await offersIn(rahul.token)).toEqual(["Second strap half price"]);
  });

  it("refuses the second of two checkouts racing for the last use", async () => {
    const shop = await seedShop();
    await offer({ usageLimit: 1 });
    const one = await shopper([[shop.black, 2]]);
    const two = await shopper([[shop.black, 2]]);

    const results = await Promise.all([one.placeOrder(), two.placeOrder()]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(results.find((res) => res.status === 409).body.message).toBe('The offer "Second strap half price" has just run out. Please review your cart.');
    expect((await Promotion.findOne().lean()).usedCount).toBe(1);
  });

  it("places the order without the free gift when the last one went during checkout", async () => {
    const shop = await seedShop();
    const category = await Category.findOne();
    const giftProduct = await Product.create({ name: "Gift Loop", slug: "gift-loop", description: "Gift", categoryIds: [category._id], images: ["https://example.com/g.jpg"], minPrice: 49900 });
    const gift = await ProductVariant.create({ productId: giftProduct._id, sku: "GIFT-1", price: 49900, stock: 1, lugWidthId: shop.tan.lugWidthId });
    await Promotion.create({ name: "Gift", title: "Free loop", type: "free_gift", giftVariantId: gift._id });
    const buyer = await shopper([[shop.tan, 1]]);

    const real = inventoryService.takeForOrder;
    jest.spyOn(inventoryService, "takeForOrder").mockImplementation((line, onRollback) => {
      if (String(line.variantId) === String(gift._id)) throw new AppError("Gift Loop sold out while you were checking out.", 409);
      return real(line, onRollback);
    });

    const placed = await buyer.placeOrder();
    expect(placed.status).toBe(201);
    expect(placed.body.data.items.map((item) => item.sku)).toEqual(["CT-TAN"]);
    expect(placed.body.data.promotions).toEqual([]);
    expect((await Promotion.findOne().lean()).usedCount).toBe(0);
  });

  it("shows the limits and the uses in the admin list", async () => {
    const { token } = await admin();
    const created = await api().post("/api/promotions").set(bearer(token)).send({ name: "Weekend", title: "20% off the second", type: "second_item_discount", percentOff: 20, usageLimit: 100, perCustomerLimit: 2 });
    expect(created.body.data).toMatchObject({ usageLimit: 100, perCustomerLimit: 2, usedCount: 0 });
    const bad = await api().post("/api/promotions").set(bearer(token)).send({ name: "Bad", title: "Bad", type: "free_shipping", perCustomerLimit: 0 });
    expect(bad.status).toBe(400);
  });

  it("recounts uses for offers made before they were counted", async () => {
    const shop = await seedShop();
    const promotion = await offer({});
    const buyer = await shopper([[shop.tan, 1], [shop.black, 1]]);
    await buyer.placeOrder();
    await Promotion.updateOne({ _id: promotion._id }, { $set: { usedCount: 0 } });

    expect((await repairData()).promotionUses).toBe(1);
    expect((await Promotion.findById(promotion._id).lean()).usedCount).toBe(1);
  });
});

describe("small data fixes (C33)", () => {
  it("never hands a failed checkout's order number to the next order", async () => {
    const shop = await seedShop();
    const buyer = await shopper([[shop.tan, 1]]);
    const first = (await buyer.placeOrder()).body.data.orderNumber;

    await api().post("/api/cart/items").set(bearer(buyer.token)).send({ variantId: shop.tan._id, quantity: 1 });
    jest.spyOn(inventoryService, "takeForOrder").mockImplementationOnce(() => {
      throw new AppError("Classic Tan sold out while you were checking out. Please review your cart.", 409);
    });
    expect((await buyer.placeOrder()).status).toBe(409);
    jest.restoreAllMocks();

    const third = (await buyer.placeOrder()).body.data.orderNumber;
    const sequence = (number) => Number(number.slice(-4));
    expect(sequence(third)).toBe(sequence(first) + 2);
    expect(await Order.countDocuments({ orderNumber: third })).toBe(1);
  });

  it("lets old daily counters and old activity entries expire", async () => {
    const shop = await seedShop();
    const buyer = await shopper([[shop.tan, 1]]);
    await buyer.placeOrder();

    const counter = await Counter.findOne({ _id: /^order-/ }).lean();
    expect(counter.lastUsedAt).toBeInstanceOf(Date);

    const ttl = (indexes, key) => indexes.find((index) => JSON.stringify(index.key) === JSON.stringify(key))?.expireAfterSeconds;
    expect(ttl(await Counter.collection.indexes(), { lastUsedAt: 1 })).toBe(30 * 24 * 60 * 60);
    expect(ttl(await ActivityLog.collection.indexes(), { createdAt: -1 })).toBe(365 * 24 * 60 * 60);
  });

  it("measures lug widths in mm only", async () => {
    await expect(LugWidth.create({ value: 20, unit: "cm", label: "20cm" })).rejects.toThrow("Lug widths are measured in mm");
    await expect(LugWidth.create({ value: 20, label: "20mm" })).resolves.toMatchObject({ unit: "mm" });
  });
});
