const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const setup = async () => {
  const { token } = await createAdmin();
  const category = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  const lugWidth = await LugWidth.create({ value: 20, unit: "mm", label: "20mm" });

  const productBody = {
    name: "Classic Tan",
    slug: "classic-tan",
    description: "Full-grain leather strap",
    categoryIds: [category._id.toString()],
    strapType: "leather",
    images: ["https://example.com/tan.jpg"],
  };

  return { token, lugWidth, productBody };
};

describe("products", () => {
  it("creates a product with isNewArrival false (regression: Mongoose isNew clash)", async () => {
    const { token, productBody } = await setup();

    const res = await api()
      .post("/api/products")
      .set(bearer(token))
      .send({ ...productBody, isNewArrival: false });

    expect(res.status).toBe(201);
    expect(res.body.data.isNewArrival).toBe(false);

    const fetched = await api().get(`/api/products/${res.body.data._id}`);
    expect(fetched.status).toBe(200);
  });

  it("filters by isNewArrival", async () => {
    const { token, productBody } = await setup();

    await api().post("/api/products").set(bearer(token)).send({ ...productBody, isNewArrival: true });
    await api()
      .post("/api/products")
      .set(bearer(token))
      .send({ ...productBody, name: "Classic Black", slug: "classic-black" });

    const res = await api().get("/api/products?isNewArrival=true");

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe("classic-tan");
  });

  it("rejects a non-existent category id with 400", async () => {
    const { token, productBody } = await setup();

    const res = await api()
      .post("/api/products")
      .set(bearer(token))
      .send({ ...productBody, categoryIds: ["64b7f0c2a1b2c3d4e5f60718"] });

    expect(res.status).toBe(400);
  });
});

describe("product variants", () => {
  it("creates a variant, uppercases the SKU and rejects compareAtPrice below price", async () => {
    const { token, lugWidth, productBody } = await setup();
    const product = await api().post("/api/products").set(bearer(token)).send(productBody);

    const base = {
      productId: product.body.data._id,
      sku: "ct-20-tan",
      price: 2499,
      lugWidthId: lugWidth._id.toString(),
      stock: 5,
    };

    const created = await api().post("/api/product-variants").set(bearer(token)).send(base);
    expect(created.status).toBe(201);
    expect(created.body.data.sku).toBe("CT-20-TAN");

    const bad = await api()
      .post("/api/product-variants")
      .set(bearer(token))
      .send({ ...base, sku: "ct-20-black", compareAtPrice: 1000 });
    expect(bad.status).toBe(400);
  });
});
