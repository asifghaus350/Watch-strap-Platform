const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");
const WatchSize = require("../src/models/WatchSize");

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
    images: ["https://example.com/tan.jpg"],
  });
  const variant = await ProductVariant.create({
    productId: product._id,
    sku: "CT-20",
    price: 249900,
    lugWidthId: lugWidth._id,
  });
  const [apple, garmin, seiko] = await WatchBrand.create([
    { name: "Apple", slug: "apple", type: "smart" },
    { name: "Garmin", slug: "garmin", type: "smart" },
    { name: "Seiko", slug: "seiko", type: "traditional" },
  ]);

  const post = (body) =>
    api().post("/api/compatibility/mappings").set(bearer(token)).send(body);

  return { token, lugWidth, variant, apple, garmin, seiko, post };
};

const brandMapping = (variant, brand) => ({
  variantId: variant._id.toString(),
  watchBrandId: brand._id.toString(),
});

describe("watch brands", () => {
  it("defaults compatibilityMode from the brand type", async () => {
    const { apple, seiko } = await setup();

    expect(apple.compatibilityMode).toBe("explicit");
    expect(seiko.compatibilityMode).toBe("lugWidth");
  });

  it("requires a brand type on create", async () => {
    const { token } = await setup();

    const res = await api()
      .post("/api/watch-brands")
      .set(bearer(token))
      .send({ name: "Casio", slug: "casio" });

    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe("type");
  });
});

describe("compatibility mappings", () => {
  it("allows brand-level mappings of one variant to two different brands", async () => {
    const { variant, apple, garmin, post } = await setup();

    expect((await post(brandMapping(variant, apple))).status).toBe(201);
    expect((await post(brandMapping(variant, garmin))).status).toBe(201);
  });

  it("rejects mappings for a brand matched by lug width", async () => {
    const { variant, seiko, post } = await setup();

    const res = await post(brandMapping(variant, seiko));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lug width/);
  });

  it("rejects the same mapping twice with 409", async () => {
    const { variant, apple, post } = await setup();

    await post(brandMapping(variant, apple));
    const res = await post(brandMapping(variant, apple));

    expect(res.status).toBe(409);
  });

  it("rejects a model that does not belong to the series", async () => {
    const { variant, apple, garmin, post } = await setup();
    const appleSeries = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
    const garminSeries = await WatchSeries.create({ brandId: garmin._id, name: "Venu", slug: "venu" });
    const venu3 = await WatchModel.create({ seriesId: garminSeries._id, name: "Venu 3", slug: "venu-3" });

    const res = await post({
      ...brandMapping(variant, apple),
      watchSeriesId: appleSeries._id.toString(),
      watchModelId: venu3._id.toString(),
    });

    expect(res.status).toBe(400);
  });

  it("clears a level when it is updated to null", async () => {
    const { token, variant, apple, post } = await setup();
    const series = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
    const model = await WatchModel.create({ seriesId: series._id, name: "Series 9", slug: "s9" });
    const size = await WatchSize.create({ modelId: model._id, label: "45mm" });

    const created = await post({
      ...brandMapping(variant, apple),
      watchSeriesId: series._id.toString(),
      watchModelId: model._id.toString(),
      watchSizeId: size._id.toString(),
    });

    const res = await api()
      .put(`/api/compatibility/mappings/${created.body.data._id}`)
      .set(bearer(token))
      .send({ watchSizeId: null });

    expect(res.status).toBe(200);
    expect(res.body.data.watchSizeId).toBeNull();
    expect(res.body.data.watchModelId).toBe(model._id.toString());
  });

  it("returns paginated results with meta", async () => {
    const { token, variant, apple, post } = await setup();

    await post(brandMapping(variant, apple));

    const res = await api().get("/api/compatibility/mappings?limit=5").set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 1, limit: 5, total: 1, totalPages: 1 });
  });

  it("lists mappings with the strap and watch names for the admin screen", async () => {
    const { token, variant, apple, post } = await setup();
    const series = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
    await post({ ...brandMapping(variant, apple), watchSeriesId: series._id.toString() });

    const res = await api().get(`/api/compatibility/mappings?watchBrandId=${apple._id}`).set(bearer(token));

    expect(res.body.data[0]).toMatchObject({
      variantId: { sku: "CT-20", productId: { name: "Classic Tan" } },
      watchBrandId: { name: "Apple" },
      watchSeriesId: { name: "Series 9" },
      watchModelId: null,
      watchSizeId: null,
    });
  });

  it("creates many mappings at once and skips ones that exist", async () => {
    const { token, variant, apple, garmin, post } = await setup();
    await post(brandMapping(variant, apple));

    const res = await api()
      .post("/api/compatibility/mappings/bulk")
      .set(bearer(token))
      .send({ mappings: [brandMapping(variant, apple), brandMapping(variant, garmin), brandMapping(variant, garmin)] });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ createdCount: 1, skippedCount: 2 });
  });

  it("is admin-only", async () => {
    expect((await api().get("/api/compatibility/mappings")).status).toBe(401);
  });
});

describe("watch sizes", () => {
  it("rejects a duplicate size label for the same model", async () => {
    const { token, apple } = await setup();
    const series = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
    const model = await WatchModel.create({ seriesId: series._id, name: "Series 9", slug: "s9" });

    const create = () =>
      api()
        .post(`/api/watch-models/${model._id}/sizes`)
        .set(bearer(token))
        .send({ label: "45mm" });

    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
  });
});
