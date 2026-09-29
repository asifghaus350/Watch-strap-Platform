const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const setup = async () => {
  const { token } = await createAdmin();
  const leather = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  const appleDevice = await Category.create({
    name: "Apple Watch Straps",
    slug: "apple-watch-straps",
    type: "device",
  });
  const lugWidth = await LugWidth.create({ value: 20, unit: "mm", label: "20mm" });

  const productBody = {
    name: "Classic Tan",
    slug: "classic-tan",
    description: "Full-grain leather strap",
    categoryIds: [leather._id.toString()],
    images: ["https://example.com/tan.jpg"],
  };

  const createProduct = (body = productBody) =>
    api().post("/api/products").set(bearer(token)).send(body);

  const createVariant = (productId, body) =>
    api()
      .post("/api/product-variants")
      .set(bearer(token))
      .send({ productId, lugWidthId: lugWidth._id.toString(), ...body });

  return { token, appleDevice, lugWidth, productBody, createProduct, createVariant };
};

describe("products", () => {
  it("creates a product with isNewArrival false (regression: Mongoose isNew clash)", async () => {
    const { productBody, createProduct } = await setup();

    const res = await createProduct({ ...productBody, isNewArrival: false });

    expect(res.status).toBe(201);
    expect(res.body.data.isNewArrival).toBe(false);
    expect((await api().get(`/api/products/${res.body.data._id}`)).status).toBe(200);
  });

  it("requires at least one strapType category", async () => {
    const { productBody, appleDevice, createProduct } = await setup();

    const res = await createProduct({
      ...productBody,
      categoryIds: [appleDevice._id.toString()],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/strapType/);
  });

  it("rejects a non-existent category id with 400", async () => {
    const { productBody, createProduct } = await setup();

    const res = await createProduct({
      ...productBody,
      categoryIds: ["64b7f0c2a1b2c3d4e5f60718"],
    });

    expect(res.status).toBe(400);
  });

  it("never accepts derived fields from the request", async () => {
    const { productBody, createProduct } = await setup();

    const res = await createProduct({ ...productBody, minPrice: 1, onSale: true, soldCount: 99 });

    expect(res.status).toBe(201);
    expect(res.body.data.minPrice).toBeNull();
    expect(res.body.data.onSale).toBe(false);
    expect(res.body.data.soldCount).toBe(0);
  });

  it("hides an inactive product's page from the public but not from admins", async () => {
    const { token, productBody, createProduct } = await setup();
    const created = await createProduct(productBody);
    const id = created.body.data._id;

    await api().patch(`/api/products/${id}/status`).set(bearer(token)).send({ isActive: false });

    expect((await api().get(`/api/products/${id}`)).status).toBe(404);
    expect((await api().get("/api/products/slug/classic-tan")).status).toBe(404);
    expect(
      (await api().get(`/api/products/${id}?includeInactive=true`).set(bearer(token))).status
    ).toBe(200);
  });
});

describe("product variants", () => {
  it("stores money as integer paise and rejects fractions", async () => {
    const { createProduct, createVariant } = await setup();
    const product = await createProduct();

    const ok = await createVariant(product.body.data._id, { sku: "ct-20-tan", price: 249900 });
    expect(ok.status).toBe(201);
    expect(ok.body.data.price).toBe(249900);
    expect(ok.body.data.sku).toBe("CT-20-TAN");

    const fraction = await createVariant(product.body.data._id, {
      sku: "ct-20-black",
      price: 2499.5,
    });
    expect(fraction.status).toBe(400);
  });

  it("requires a lug width for standard straps but not for proprietary ones", async () => {
    const { token, createProduct } = await setup();
    const product = await createProduct();
    const post = (body) =>
      api()
        .post("/api/product-variants")
        .set(bearer(token))
        .send({ productId: product.body.data._id, price: 349900, ...body });

    const standard = await post({ sku: "std-1" });
    expect(standard.status).toBe(400);
    expect(standard.body.errors[0].field).toBe("lugWidthId");

    const proprietary = await post({ sku: "apple-1", fitting: "proprietary" });
    expect(proprietary.status).toBe(201);
    expect(proprietary.body.data.fitting).toBe("proprietary");
  });

  it("rejects compareAtPrice below price and an inverted wrist range", async () => {
    const { createProduct, createVariant } = await setup();
    const product = await createProduct();
    const id = product.body.data._id;

    expect(
      (await createVariant(id, { sku: "a1", price: 249900, compareAtPrice: 100000 })).status
    ).toBe(400);
    expect(
      (await createVariant(id, { sku: "a2", price: 249900, wristSizeMin: 200, wristSizeMax: 150 }))
        .status
    ).toBe(400);
  });

  it("keeps the product's minPrice, maxPrice and onSale in sync with active variants", async () => {
    const { token, createProduct, createVariant } = await setup();
    const product = await createProduct();
    const id = product.body.data._id;

    await createVariant(id, { sku: "v1", price: 249900 });
    const cheap = await createVariant(id, { sku: "v2", price: 199900, compareAtPrice: 249900 });

    let fetched = await api().get(`/api/products/${id}`);
    expect(fetched.body.data).toMatchObject({ minPrice: 199900, maxPrice: 249900, onSale: true });

    await api()
      .patch(`/api/product-variants/${cheap.body.data._id}/status`)
      .set(bearer(token))
      .send({ isActive: false });

    fetched = await api().get(`/api/products/${id}`);
    expect(fetched.body.data).toMatchObject({ minPrice: 249900, maxPrice: 249900, onSale: false });

    const onSale = await api().get("/api/products?onSale=true");
    expect(onSale.body.data).toHaveLength(0);
  });

  it("ends a sale when compareAtPrice is updated to null", async () => {
    const { token, createProduct, createVariant } = await setup();
    const product = await createProduct();
    const variant = await createVariant(product.body.data._id, {
      sku: "v1",
      price: 199900,
      compareAtPrice: 249900,
    });

    const res = await api()
      .put(`/api/product-variants/${variant.body.data._id}`)
      .set(bearer(token))
      .send({ compareAtPrice: null });

    expect(res.status).toBe(200);
    expect(res.body.data.compareAtPrice).toBeNull();

    const fetched = await api().get(`/api/products/${product.body.data._id}`);
    expect(fetched.body.data.onSale).toBe(false);
  });
});
