const { db, api, bearer, createUser } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const commerce = require("../src/config/commerce");
const storeDefaults = require("../src/config/storeDefaults");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const catalog = async () => {
  const category = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  const lug20 = await LugWidth.create({ value: 20, unit: "mm", label: "20mm" });
  const product = await Product.create({
    name: "Classic Tan",
    slug: "classic-tan",
    description: "Leather strap",
    categoryIds: [category._id],
    images: ["https://example.com/tan.jpg"],
    minPrice: 99900,
  });
  const [cheap, pricey, soldOut] = await ProductVariant.create([
    { productId: product._id, sku: "CT-1", price: 99900, stock: 5, lugWidthId: lug20._id },
    { productId: product._id, sku: "CT-2", price: 149900, stock: 20, lugWidthId: lug20._id },
    { productId: product._id, sku: "CT-3", price: 99900, stock: 0, lugWidthId: lug20._id },
  ]);
  return { product, cheap, pricey, soldOut };
};

const address = {
  fullName: "Asha Rao",
  phone: "+91 98765-43210",
  addressLine1: "12 MG Road",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560 001",
};

describe("addresses", () => {
  it("normalizes phone and PIN, and makes the first address the default", async () => {
    const { token } = await createUser();

    const res = await api().post("/api/addresses").set(bearer(token)).send(address);

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ phone: "9876543210", postalCode: "560001", isDefault: true, country: "India" });
  });

  it("rejects an invalid phone or PIN", async () => {
    const { token } = await createUser();

    const res = await api()
      .post("/api/addresses")
      .set(bearer(token))
      .send({ ...address, phone: "12345", postalCode: "0123" });

    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(["phone", "postalCode"]);
  });

  it("keeps exactly one default and promotes another when the default is deleted", async () => {
    const { token } = await createUser();
    const post = (body) => api().post("/api/addresses").set(bearer(token)).send(body);

    const first = await post(address);
    const second = await post({ ...address, addressLine1: "5 Park Street" });
    expect(second.body.data.isDefault).toBe(false);

    await api().patch(`/api/addresses/${second.body.data._id}/default`).set(bearer(token));
    let list = await api().get("/api/addresses").set(bearer(token));
    expect(list.body.data.filter((a) => a.isDefault).map((a) => a._id)).toEqual([second.body.data._id]);

    await api().delete(`/api/addresses/${second.body.data._id}`).set(bearer(token));
    list = await api().get("/api/addresses").set(bearer(token));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ _id: first.body.data._id, isDefault: true });
  });

  it("never exposes another customer's address", async () => {
    const owner = await createUser();
    const other = await createUser();
    const created = await api().post("/api/addresses").set(bearer(owner.token)).send(address);
    const id = created.body.data._id;

    expect((await api().get(`/api/addresses/${id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().put(`/api/addresses/${id}`).set(bearer(other.token)).send({ city: "Pune" })).status).toBe(404);
    expect((await api().delete(`/api/addresses/${id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().get("/api/addresses")).status).toBe(401);
  });

  it(`limits a customer to ${commerce.maxAddressesPerUser} addresses`, async () => {
    const { token } = await createUser();
    for (let i = 0; i < commerce.maxAddressesPerUser; i += 1) {
      await api().post("/api/addresses").set(bearer(token)).send(address);
    }

    expect((await api().post("/api/addresses").set(bearer(token)).send(address)).status).toBe(400);
  });
});

describe("cart", () => {
  it("adds items, merges quantities and prices the cart from the catalog", async () => {
    const { token } = await createUser();
    const { cheap, pricey } = await catalog();
    const add = (variantId, quantity) =>
      api().post("/api/cart/items").set(bearer(token)).send({ variantId, quantity });

    await add(cheap._id, 1);
    await add(cheap._id, 2);
    const res = await add(pricey._id, 1);

    expect(res.status).toBe(201);
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0]).toMatchObject({ quantity: 3, unitPrice: 99900, lineTotal: 299700, issue: null });
    expect(res.body.data.summary).toMatchObject({
      itemCount: 4,
      subtotal: 449600,
      shipping: 0, // over the free-shipping threshold
      total: 449600,
    });
  });

  it("charges shipping below the free-shipping threshold", async () => {
    const { token } = await createUser();
    const { cheap } = await catalog();

    const res = await api().post("/api/cart/items").set(bearer(token)).send({ variantId: cheap._id });

    expect(res.body.data.summary).toMatchObject({
      subtotal: 99900,
      shipping: storeDefaults.shippingFee,
      total: 99900 + storeDefaults.shippingFee,
      amountToFreeShipping: storeDefaults.freeShippingThreshold - 99900,
    });
  });

  it("refuses more than the stock or an out-of-stock variant", async () => {
    const { token } = await createUser();
    const { cheap, soldOut } = await catalog();
    const add = (variantId, quantity) =>
      api().post("/api/cart/items").set(bearer(token)).send({ variantId, quantity });

    const tooMany = await add(cheap._id, 6);
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.message).toBe("Only 5 left in stock");

    expect((await add(soldOut._id, 1)).status).toBe(409);
    expect((await add(cheap._id, 11)).status).toBe(400); // above the per-item maximum
  });

  it("refuses an inactive variant or product", async () => {
    const { token } = await createUser();
    const { product, cheap } = await catalog();
    await Product.updateOne({ _id: product._id }, { isActive: false });

    const res = await api().post("/api/cart/items").set(bearer(token)).send({ variantId: cheap._id });

    expect(res.status).toBe(400);
  });

  it("flags lines that became unavailable and leaves them out of the totals", async () => {
    const { token } = await createUser();
    const { cheap, pricey } = await catalog();
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: cheap._id, quantity: 4 });
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: pricey._id });

    await ProductVariant.updateOne({ _id: cheap._id }, { stock: 2 });
    await ProductVariant.updateOne({ _id: pricey._id }, { isActive: false });

    const res = await api().get("/api/cart").set(bearer(token));

    expect(res.body.data.items.map((line) => line.issue)).toEqual(["limited_stock", "unavailable"]);
    expect(res.body.data.summary).toMatchObject({ itemCount: 0, subtotal: 0, shipping: 0, hasIssues: true });
  });

  it("updates, removes and clears items", async () => {
    const { token } = await createUser();
    const { cheap, pricey } = await catalog();
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: cheap._id });
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: pricey._id });

    const updated = await api().put(`/api/cart/items/${cheap._id}`).set(bearer(token)).send({ quantity: 5 });
    expect(updated.body.data.items[0].quantity).toBe(5);

    const removed = await api().delete(`/api/cart/items/${cheap._id}`).set(bearer(token));
    expect(removed.body.data.items.map((line) => line.sku)).toEqual(["CT-2"]);

    const cleared = await api().delete("/api/cart").set(bearer(token));
    expect(cleared.body.data.items).toEqual([]);

    expect((await api().put(`/api/cart/items/${cheap._id}`).set(bearer(token)).send({ quantity: 1 })).status).toBe(404);
  });

  it("prices a guest cart without login", async () => {
    const { cheap } = await catalog();

    const res = await api()
      .post("/api/cart/preview")
      .send({ items: [{ variantId: cheap._id, quantity: 2 }] });

    expect(res.status).toBe(200);
    expect(res.body.data.summary.subtotal).toBe(199800);
  });

  it("merges a guest cart at login, capping quantities and skipping unavailable items", async () => {
    const { token } = await createUser();
    const { cheap, pricey, soldOut } = await catalog();
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: cheap._id, quantity: 3 });

    const res = await api()
      .post("/api/cart/merge")
      .set(bearer(token))
      .send({
        items: [
          { variantId: cheap._id, quantity: 4 }, // 3 + 4 capped at stock 5
          { variantId: pricey._id, quantity: 2 },
          { variantId: soldOut._id, quantity: 1 },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.skipped).toBe(1);
    expect(res.body.data.items.map((line) => [line.sku, line.quantity])).toEqual([
      ["CT-1", 5],
      ["CT-2", 2],
    ]);
  });

  it("survives the cart being opened and merged at the same moment (first login)", async () => {
    const { token } = await createUser();
    const { cheap } = await catalog();

    const [get, merge] = await Promise.all([
      api().get("/api/cart").set(bearer(token)),
      api()
        .post("/api/cart/merge")
        .set(bearer(token))
        .send({ items: [{ variantId: cheap._id, quantity: 1 }] }),
    ]);

    expect(get.status).toBe(200);
    expect(merge.status).toBe(200);
    const final = await api().get("/api/cart").set(bearer(token));
    expect(final.body.data.items).toHaveLength(1);
  });

  it("keeps carts separate per customer", async () => {
    const a = await createUser();
    const b = await createUser();
    const { cheap } = await catalog();
    await api().post("/api/cart/items").set(bearer(a.token)).send({ variantId: cheap._id });

    const res = await api().get("/api/cart").set(bearer(b.token));

    expect(res.body.data.items).toEqual([]);
  });
});

describe("wishlist", () => {
  it("saves a product once and lists it as a card", async () => {
    const { token } = await createUser();
    const { product } = await catalog();

    const first = await api().post(`/api/wishlist/${product._id}`).set(bearer(token));
    const second = await api().post(`/api/wishlist/${product._id}`).set(bearer(token));

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);

    const list = await api().get("/api/wishlist").set(bearer(token));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ slug: "classic-tan", inStock: true, available: true });
  });

  it("marks a product unavailable after it is deactivated, and removes it", async () => {
    const { token } = await createUser();
    const { product } = await catalog();
    await api().post(`/api/wishlist/${product._id}`).set(bearer(token));
    await Product.updateOne({ _id: product._id }, { isActive: false });

    const list = await api().get("/api/wishlist").set(bearer(token));
    expect(list.body.data[0].available).toBe(false);

    const removed = await api().delete(`/api/wishlist/${product._id}`).set(bearer(token));
    expect(removed.body.data).toEqual([]);
  });

  it("rejects unknown products and requires login", async () => {
    const { token } = await createUser();

    expect((await api().post("/api/wishlist/64b7f0c2a1b2c3d4e5f60718").set(bearer(token))).status).toBe(404);
    expect((await api().get("/api/wishlist")).status).toBe(401);
  });
});
