const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchBrand = require("../src/models/WatchBrand");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const setup = async () => {
  const { token } = await createAdmin();
  const category = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  const lugWidth = await LugWidth.create({ value: 20, unit: "mm", label: "20mm" });
  const product = await Product.create({
    name: "Classic Tan",
    slug: "classic-tan",
    description: "Full-grain leather strap",
    categoryIds: [category._id],
    strapType: "leather",
    images: ["https://example.com/tan.jpg"],
  });
  const variant = await ProductVariant.create({
    productId: product._id,
    sku: "CT-20",
    price: 2499,
    lugWidthId: lugWidth._id,
  });
  const [seiko, citizen] = await WatchBrand.create([
    { name: "Seiko", slug: "seiko" },
    { name: "Citizen", slug: "citizen" },
  ]);

  return { token, lugWidth, variant, seiko, citizen };
};

const mappingBody = ({ variant, lugWidth }, brand) => ({
  variantId: variant._id.toString(),
  watchBrandId: brand._id.toString(),
  lugWidthId: lugWidth._id.toString(),
});

describe("compatibility mappings", () => {
  it("allows brand-level mappings of one variant to two different brands", async () => {
    const ctx = await setup();

    const first = await api()
      .post("/api/compatibility/mappings")
      .set(bearer(ctx.token))
      .send(mappingBody(ctx, ctx.seiko));
    const second = await api()
      .post("/api/compatibility/mappings")
      .set(bearer(ctx.token))
      .send(mappingBody(ctx, ctx.citizen));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
  });

  it("rejects the same mapping twice with 409", async () => {
    const ctx = await setup();
    const body = mappingBody(ctx, ctx.seiko);

    await api().post("/api/compatibility/mappings").set(bearer(ctx.token)).send(body);
    const res = await api().post("/api/compatibility/mappings").set(bearer(ctx.token)).send(body);

    expect(res.status).toBe(409);
  });

  it("returns paginated results with meta", async () => {
    const ctx = await setup();

    await api()
      .post("/api/compatibility/mappings")
      .set(bearer(ctx.token))
      .send(mappingBody(ctx, ctx.seiko));

    const res = await api().get("/api/compatibility/mappings?limit=5").set(bearer(ctx.token));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 1, limit: 5, total: 1, totalPages: 1 });
  });

  it("is admin-only", async () => {
    expect((await api().get("/api/compatibility/mappings")).status).toBe(401);
  });
});
