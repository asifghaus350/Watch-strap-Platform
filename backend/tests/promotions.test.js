const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin, coupon, stockOf } = require("./shopFixtures");
const Promotion = require("../src/models/Promotion");
const Order = require("../src/models/Order");
const Category = require("../src/models/Category");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const LugWidth = require("../src/models/LugWidth");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const offer = (fields) => Promotion.create({ name: fields.type, title: fields.title ?? fields.type, ...fields });

/** A ₹499 nylon strap to give away. */
const giftStrap = async (stock = 3) => {
  const category = await Category.create({ name: "Nylon", slug: "nylon", type: "strapType" });
  const lug = await LugWidth.findOne() ?? (await LugWidth.create({ value: 20, unit: "mm", label: "20mm" }));
  const product = await Product.create({ name: "Gift Nylon", slug: "gift-nylon", description: "Nylon", categoryIds: [category._id], images: ["https://example.com/n.jpg"], minPrice: 49900 });
  return ProductVariant.create({ productId: product._id, sku: "GIFT-NYL", price: 49900, stock, lugWidthId: lug._id });
};

describe("promotions admin", () => {
  it("creates, lists with state and usage, updates and turns off an offer", async () => {
    const { token } = await admin();
    const create = await api()
      .post("/api/promotions")
      .set(bearer(token))
      .send({ name: "Pair deal", title: "Second strap 20% off", type: "second_item_discount", percentOff: 20, bundlePrice: 99900 });

    expect(create.status).toBe(201);
    expect(create.body.data).toMatchObject({ state: "live", percentOff: 20, bundlePrice: null, usage: { orders: 0, discount: 0 } });

    const later = await api()
      .post("/api/promotions")
      .set(bearer(token))
      .send({ name: "Diwali", title: "Free delivery", type: "free_shipping", startAt: "2099-10-20T00:00:00.000Z" });
    expect(later.body.data.state).toBe("scheduled");

    const live = await api().get("/api/promotions?state=live").set(bearer(token));
    expect(live.body.data.map((item) => item.name)).toEqual(["Pair deal"]);

    const id = create.body.data._id;
    const update = await api().put(`/api/promotions/${id}`).set(bearer(token)).send({ percentOff: 25 });
    expect(update.body.data.percentOff).toBe(25);

    const off = await api().patch(`/api/promotions/${id}/status`).set(bearer(token)).send({ isActive: false });
    expect(off.body.data.state).toBe("off");
    expect((await api().get("/api/promotions/live")).body.data).toEqual([]);
  });

  it.each([
    [{ type: "second_item_discount" }, "Percent off is required for this type of offer"],
    [{ type: "bundle", bundleSize: 3 }, "Bundle price is required for this type of offer"],
    [{ type: "free_gift" }, "Gift variant is required for this type of offer"],
    [{ type: "free_gift", giftVariantId: "0123456789abcdef01234567" }, "The gift variant was not found or is not active"],
    [{ type: "free_shipping", startAt: "2026-10-10", endAt: "2026-10-01" }, "The end date must be after the start date"],
    [{ type: "free_shipping", scope: { categoryIds: ["0123456789abcdef01234567"] } }, "A category in the offer's scope was not found"],
  ])("refuses %j", async (fields, message) => {
    const { token } = await admin();
    const res = await api().post("/api/promotions").set(bearer(token)).send({ name: "x", title: "x", ...fields });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(message);
  });

  it("is managed by admins only, while live offers are public", async () => {
    const { token } = await createUser();

    expect((await api().get("/api/promotions").set(bearer(token))).status).toBe(403);
    expect((await api().post("/api/promotions").send({})).status).toBe(401);
    expect((await api().get("/api/promotions/live")).status).toBe(200);
  });
});

describe("promotions at checkout", () => {
  it("shows the discount in the cart and saves it on the order, with the coupon applied after it", async () => {
    const { tan, black } = await seedShop();
    const pair = await offer({ type: "second_item_discount", percentOff: 50, title: "Second strap half price" });
    await coupon({ code: "SAVE10", discountType: "percentage", discountValue: 10 });
    const customer = await shopper([[tan, 1], [black, 1]]);

    const cart = await api().get("/api/cart").set(bearer(customer.token));
    expect(cart.body.data.summary).toMatchObject({
      subtotal: 249800,
      promotionDiscount: 49900, // half of the cheaper ₹999 strap, rounded down to rupees
      promotions: [{ promotionId: String(pair._id), title: "Second strap half price", type: "second_item_discount", discount: 49900 }],
      total: 249800 - 49900, // ₹1,999 after the offer: free delivery
    });

    const order = (await customer.placeOrder({ couponCode: "SAVE10" })).body.data;
    // Coupon: 10% of ₹1,999 = ₹199 (rounded down), then ₹1,800 < ₹1,999 brings back delivery.
    expect(order).toMatchObject({ subtotal: 249800, promotionDiscount: 49900, discount: 19900, shippingFee: 9900, total: 249800 - 49900 - 19900 + 9900 });
    expect(order.promotions).toEqual([expect.objectContaining({ title: "Second strap half price", discount: 49900 })]);
  });

  it("gives a free gift as a ₹0 line and takes its stock", async () => {
    const { tan } = await seedShop();
    const gift = await giftStrap(2);
    await offer({ type: "free_gift", giftVariantId: gift._id, minSubtotal: 99900, title: "Free nylon strap" });
    const customer = await shopper([[tan, 1]]);

    const cart = await api().get("/api/cart").set(bearer(customer.token));
    expect(cart.body.data.gift).toMatchObject({ sku: "GIFT-NYL", unitPrice: 0, lineTotal: 0, isGift: true, promotionTitle: "Free nylon strap" });
    expect(cart.body.data.summary.subtotal).toBe(99900);

    const order = (await customer.placeOrder()).body.data;
    expect(order.items).toEqual([
      expect.objectContaining({ sku: "CT-TAN", isGift: false }),
      expect.objectContaining({ sku: "GIFT-NYL", isGift: true, unitPrice: 0, lineTotal: 0 }),
    ]);
    expect(await stockOf(gift)).toBe(1);
    expect((await Product.findById(gift.productId)).soldCount).toBe(0);

    // Cancelling puts the gift back too.
    await api().patch(`/api/orders/${order._id}/cancel`).set(bearer(customer.token)).send({});
    expect(await stockOf(gift)).toBe(2);
  });

  it("leaves the gift out when a coupon takes the order under the gift's minimum", async () => {
    const { tan } = await seedShop();
    const gift = await giftStrap(2);
    await offer({ type: "free_gift", giftVariantId: gift._id, minSubtotal: 99900, title: "Free nylon strap" });
    await coupon({ code: "SAVE10", discountType: "percentage", discountValue: 10 });
    const customer = await shopper([[tan, 1]]);

    // ₹999 in the cart: the gift shows. With 10% off, ₹900 is paid: no gift.
    expect((await api().get("/api/cart").set(bearer(customer.token))).body.data.gift).toMatchObject({ sku: "GIFT-NYL" });
    const order = (await customer.placeOrder({ couponCode: "SAVE10" })).body.data;
    expect(order.items).toEqual([expect.objectContaining({ sku: "CT-TAN" })]);
    expect(order.promotions).toEqual([]);
    expect(order.discount).toBe(9900);
    expect(await stockOf(gift)).toBe(2);
  });

  it("gives free delivery from a free-shipping offer", async () => {
    const { tan } = await seedShop();
    await offer({ type: "free_shipping", title: "Free delivery this week" });

    const preview = await api().post("/api/cart/preview").send({ items: [{ variantId: tan._id, quantity: 1 }] });
    expect(preview.body.data.summary).toMatchObject({ subtotal: 99900, shipping: 0, total: 99900, amountToFreeShipping: 0 });
  });

  it("gives a signup offer on the first order only, and never to guests", async () => {
    const { tan } = await seedShop();
    await offer({ type: "signup", percentOff: 10, title: "10% off your first order" });

    const guest = await api().post("/api/cart/preview").send({ items: [{ variantId: tan._id, quantity: 1 }] });
    expect(guest.body.data.summary.promotionDiscount).toBe(0);

    const customer = await shopper([[tan, 1]]);
    const first = (await customer.placeOrder()).body.data;
    expect(first.promotionDiscount).toBe(9900);

    await api().post("/api/cart/items").set(bearer(customer.token)).send({ variantId: tan._id, quantity: 1 });
    const again = await api().get("/api/cart").set(bearer(customer.token));
    expect(again.body.data.summary.promotionDiscount).toBe(0);
  });

  it("counts usage on the admin list and includes promotions in the sales report", async () => {
    const { tan, black } = await seedShop();
    const pair = await offer({ type: "second_item_discount", percentOff: 50 });
    const customer = await shopper([[tan, 1], [black, 1]]);
    await customer.placeOrder();
    const { token } = await admin();

    const list = await api().get("/api/promotions").set(bearer(token));
    expect(list.body.data[0]).toMatchObject({ _id: String(pair._id), usage: { orders: 1, discount: 49900 } });

    const report = await api().get("/api/admin/reports/sales").set(bearer(token));
    expect(report.body.data.summary).toMatchObject({ grossSales: 249800, discounts: 49900, revenue: 249800 - 49900 });
    expect(await Order.countDocuments({ "promotions.promotionId": pair._id })).toBe(1);
  });
});
