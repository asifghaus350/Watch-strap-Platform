const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin, stockOf } = require("./shopFixtures");
const Bundle = require("../src/models/Bundle");
const Promotion = require("../src/models/Promotion");
const Order = require("../src/models/Order");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

/**
 * Classic Tan (tan ₹999, black ₹1,499) from seedShop, plus a sailcloth
 * strap at ₹1,299. Bought separately the cheapest pair is ₹2,298.
 */
const seedTwo = async () => {
  const shop = await seedShop();
  const category = await Category.create({ name: "Sailcloth", slug: "sailcloth", type: "strapType" });
  const lug = await LugWidth.findOne();
  const sail = await Product.create({
    name: "Regatta Sail",
    slug: "regatta-sail",
    description: "Sailcloth strap",
    categoryIds: [category._id],
    images: ["https://example.com/sail.jpg"],
    minPrice: 129900,
    maxPrice: 129900,
  });
  const blue = await ProductVariant.create({ productId: sail._id, sku: "RS-BLU", price: 129900, stock: 4, lugWidthId: lug._id });
  return { ...shop, sail, blue };
};

const createSet = (shop, fields = {}) =>
  Bundle.create({ name: "Desk to Weekend", slug: "desk-to-weekend", productIds: [shop.product._id, shop.sail._id], price: 199900, ...fields });

describe("sets admin", () => {
  it("creates, lists with state and usage, updates, turns off and deletes a set", async () => {
    const shop = await seedTwo();
    const { token } = await admin();

    const create = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Desk to Weekend", slug: "desk-to-weekend", productIds: [shop.product._id, shop.sail._id], price: 199900, description: "Office and weekend" });
    expect(create.status).toBe(201);
    expect(create.body.message).toBe("Set Desk to Weekend created");
    expect(create.body.data).toMatchObject({
      state: "live",
      price: 199900,
      separately: 229800,
      saving: 29900,
      usage: { orders: 0, discount: 0 },
      products: [expect.objectContaining({ name: "Classic Tan" }), expect.objectContaining({ name: "Regatta Sail" })],
    });

    const later = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Diwali pair", slug: "diwali-pair", productIds: [shop.sail._id, shop.product._id], price: 189900, startAt: "2099-10-20T00:00:00.000Z" });
    expect(later.body.data.state).toBe("scheduled");

    const live = await api().get("/api/bundles/all?state=live").set(bearer(token));
    expect(live.body.data.map((item) => item.name)).toEqual(["Desk to Weekend"]);

    const id = create.body.data._id;
    const update = await api().put(`/api/bundles/${id}`).set(bearer(token)).send({ price: 189900 });
    expect(update.body.data).toMatchObject({ price: 189900, saving: 39900 });

    const off = await api().patch(`/api/bundles/${id}/status`).set(bearer(token)).send({ isActive: false });
    expect(off.body.data.state).toBe("off");
    expect((await api().get("/api/bundles")).body.data).toEqual([]);

    const removed = await api().delete(`/api/bundles/${id}`).set(bearer(token));
    expect(removed.body.message).toBe("Set Desk to Weekend deleted");
    expect(await Bundle.countDocuments()).toBe(1);
  });

  it.each([
    [(shop) => ({ price: 229800 }), "The set price must be below buying the straps separately (from ₹2,298)"],
    [(shop) => ({ productIds: [shop.product._id, shop.product._id] }), "A strap can be in the set only once"],
    [(shop) => ({ productIds: [shop.product._id] }), "A set needs 2 to 4 straps"],
    [(shop) => ({ productIds: [shop.product._id, "0123456789abcdef01234567"] }), "A strap in the set was not found"],
    [() => ({ startAt: "2026-10-10", endAt: "2026-10-01" }), "The end date must be after the start date"],
    [() => ({ slug: "Not A Slug" }), "Address must contain only lowercase letters, numbers and hyphens"],
  ])("refuses a bad set (%#)", async (change, message) => {
    const shop = await seedTwo();
    const { token } = await admin();
    const res = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Pair", slug: "pair", productIds: [shop.product._id, shop.sail._id], price: 199900, ...change(shop) });

    expect(res.status).toBe(400);
    expect([res.body.message, ...(res.body.errors ?? []).map((error) => error.message)]).toContain(message);
  });

  it("keeps each address for one set, and only admins manage sets", async () => {
    const shop = await seedTwo();
    await createSet(shop);
    const { token } = await admin();
    const taken = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Copy", slug: "desk-to-weekend", productIds: [shop.product._id, shop.sail._id], price: 199900 });
    expect(taken.status).toBe(409);
    expect(taken.body.message).toBe("Another set already uses this address");

    const { token: customer } = await shopper();
    expect((await api().get("/api/bundles/all").set(bearer(customer))).status).toBe(403);
    expect((await api().post("/api/bundles").set(bearer(customer)).send({})).status).toBe(403);
  });
});

describe("sets in the activity log", () => {
  it("records creating and deleting a set", async () => {
    const shop = await seedTwo();
    const { token } = await admin();
    const created = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Weekend", slug: "weekend", productIds: [shop.product._id, shop.sail._id], price: 199900 });
    await api().delete(`/api/bundles/${created.body.data._id}`).set(bearer(token));

    // Entries are written after the response.
    let entries = [];
    for (let tries = 0; tries < 40 && entries.length < 2; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      entries = await ActivityLog.find({ entityType: "bundle" }).sort({ createdAt: 1, _id: 1 }).lean();
    }
    expect(entries.map((entry) => [entry.action, entry.summary])).toEqual([
      ["bundle.create", "Created set Weekend"],
      ["bundle.delete", "Deleted set Weekend"],
    ]);
  });
});

describe("sets on the storefront", () => {
  it("lists live sets, the sets with a product, and one set with its sizes", async () => {
    const shop = await seedTwo();
    await createSet(shop);

    const list = await api().get("/api/bundles");
    expect(list.body.data).toEqual([
      expect.objectContaining({
        name: "Desk to Weekend",
        price: 199900,
        separately: 229800,
        saving: 29900,
        products: [expect.objectContaining({ slug: "classic-tan", image: "https://example.com/tan.jpg" }), expect.objectContaining({ slug: "regatta-sail" })],
      }),
    ]);
    expect((await api().get(`/api/bundles?productId=${shop.sail._id}`)).body.data).toHaveLength(1);
    expect((await api().get("/api/bundles?productId=0123456789abcdef01234567")).body.data).toEqual([]);

    const detail = await api().get("/api/bundles/slug/desk-to-weekend");
    expect(detail.status).toBe(200);
    expect(detail.body.data.products[0].variants.map((variant) => variant.sku)).toEqual(["CT-TAN", "CT-BLK"]);
    expect(detail.body.data.products[1].variants[0].lugWidthId.label).toBe("20mm");
  });

  it("hides a set while one of its straps is not on sale", async () => {
    const shop = await seedTwo();
    await createSet(shop);
    await Product.updateOne({ _id: shop.sail._id }, { isActive: false });

    expect((await api().get("/api/bundles")).body.data).toEqual([]);
    expect((await api().get("/api/bundles/slug/desk-to-weekend")).status).toBe(404);

    const { token } = await shopper([[shop.tan, 1]]);
    const cart = await api().get("/api/cart").set(bearer(token));
    expect(cart.body.data.summary.promotionHints).toEqual([]);
  });
});

describe("sets in the cart and orders", () => {
  it("prices a complete set at the set price and hints at the missing strap", async () => {
    const shop = await seedTwo();
    const set = await createSet(shop);

    const { token, placeOrder } = await shopper([[shop.tan, 1]]);
    const half = await api().get("/api/cart").set(bearer(token));
    expect(half.body.data.summary.promotionHints).toEqual([
      { promotionId: String(set._id), title: "Desk to Weekend", message: "Add Regatta Sail to get: Desk to Weekend" },
    ]);

    const full = await api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.blue._id });
    expect(full.body.data.summary).toMatchObject({
      subtotal: 229800,
      promotionDiscount: 29900,
      promotions: [{ promotionId: String(set._id), title: "Desk to Weekend", type: "set", discount: 29900 }],
      promotionHints: [],
    });

    const order = await placeOrder();
    expect(order.status).toBe(201);
    const saved = await Order.findById(order.body.data._id).lean();
    expect(saved.promotionDiscount).toBe(29900);
    expect(saved.promotions).toEqual([expect.objectContaining({ type: "set", title: "Desk to Weekend", discount: 29900 })]);

    const { token: adminToken } = await admin();
    const listed = await api().get("/api/bundles/all").set(bearer(adminToken));
    expect(listed.body.data[0].usage).toEqual({ orders: 1, discount: 29900 });
  });

  it("gives every complete set its saving, dearest straps first", async () => {
    const shop = await seedTwo();
    await createSet(shop);
    const { token } = await shopper([
      [shop.tan, 1],
      [shop.black, 1],
      [shop.blue, 1],
    ]);

    // One set: black ₹1,499 + blue ₹1,299 = ₹2,798 → ₹1,999. The tan strap is left alone.
    const cart = await api().get("/api/cart").set(bearer(token));
    expect(cart.body.data.summary.promotionDiscount).toBe(79900);
  });

  it("competes with promotions: only the bigger saving applies", async () => {
    const shop = await seedTwo();
    await createSet(shop);
    await Promotion.create({ name: "Pair", title: "Second strap half price", type: "second_item_discount", percentOff: 50 });
    const { token } = await shopper([
      [shop.tan, 1],
      [shop.blue, 1],
    ]);

    // Half off the cheaper strap (₹999 → ₹499) beats the set's ₹299 saving.
    const cart = await api().get("/api/cart").set(bearer(token));
    expect(cart.body.data.summary.promotions).toEqual([expect.objectContaining({ type: "second_item_discount", discount: 49900 })]);
  });

  it("prices sets in a guest cart preview too", async () => {
    const shop = await seedTwo();
    await createSet(shop);
    const res = await api()
      .post("/api/cart/preview")
      .send({ items: [{ variantId: shop.tan._id, quantity: 1 }, { variantId: shop.blue._id, quantity: 1 }] });
    expect(res.body.data.summary.promotionDiscount).toBe(29900);
  });
});

describe("adding a set to the cart", () => {
  it("adds every strap at once", async () => {
    const shop = await seedTwo();
    const { token } = await shopper([[shop.tan, 1]]);

    const res = await api()
      .post("/api/cart/items/bulk")
      .set(bearer(token))
      .send({ items: [{ variantId: shop.tan._id, quantity: 1 }, { variantId: shop.blue._id, quantity: 1 }] });

    expect(res.status).toBe(201);
    expect(res.body.data.items.map((line) => [line.sku, line.quantity])).toEqual([
      ["CT-TAN", 2],
      ["RS-BLU", 1],
    ]);
  });

  it("adds nothing when one strap cannot be bought, and names it", async () => {
    const shop = await seedTwo();
    await ProductVariant.updateOne({ _id: shop.blue._id }, { stock: 0 });
    const { token } = await shopper();

    const res = await api()
      .post("/api/cart/items/bulk")
      .set(bearer(token))
      .send({ items: [{ variantId: shop.tan._id, quantity: 1 }, { variantId: shop.blue._id, quantity: 1 }] });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Regatta Sail: This strap is out of stock");
    expect((await api().get("/api/cart").set(bearer(token))).body.data.items).toEqual([]);
    expect(await stockOf(shop.tan)).toBe(5);
  });

  it("checks the list", async () => {
    const { token } = await shopper();
    const res = await api().post("/api/cart/items/bulk").set(bearer(token)).send({ items: [] });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([expect.objectContaining({ field: "items", message: "items must be a list of 1 to 10 straps" })]);
  });
});
