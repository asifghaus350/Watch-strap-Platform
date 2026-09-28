const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const CompatibilityMapping = require("../src/models/CompatibilityMapping");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");
const WatchSize = require("../src/models/WatchSize");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const setup = async () => {
  const { token } = await createAdmin();
  const [apple, garmin] = await WatchBrand.create([
    { name: "Apple", slug: "apple", type: "smart" },
    { name: "Garmin", slug: "garmin", type: "smart" },
  ]);
  const series9 = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
  const model = await WatchModel.create({ seriesId: series9._id, name: "Series 9", slug: "s9" });
  const size = await WatchSize.create({ modelId: model._id, label: "45mm" });
  const [lug20, lug22] = await LugWidth.create([
    { value: 20, unit: "mm", label: "20mm" },
    { value: 22, unit: "mm", label: "22mm" },
  ]);

  const put = (url, body) => api().put(url).set(bearer(token)).send(body);
  const setStatus = (url, isActive) =>
    api().patch(`${url}/status`).set(bearer(token)).send({ isActive });

  return { token, apple, garmin, series9, model, size, lug20, lug22, put, setStatus };
};

describe("update and status routes", () => {
  it("updates a brand partially and keeps other fields", async () => {
    const { apple, put } = await setup();

    const res = await put(`/api/watch-brands/${apple._id}`, { name: "Apple Inc." });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "Apple Inc.", slug: "apple", type: "smart" });
  });

  it("is admin-only", async () => {
    const { apple } = await setup();
    const { token } = await createUser();

    const res = await api()
      .put(`/api/watch-brands/${apple._id}`)
      .set(bearer(token))
      .send({ name: "Hacked" });

    expect(res.status).toBe(403);
  });

  it("rejects a slug already used within the same parent", async () => {
    const { apple, put } = await setup();
    const ultra = await WatchSeries.create({ brandId: apple._id, name: "Ultra", slug: "ultra" });

    const res = await put(`/api/watch-series/${ultra._id}`, { slug: "series-9" });

    expect(res.status).toBe(409);
  });

  it("allows the same slug under a different parent", async () => {
    const { garmin, series9, put } = await setup();

    const res = await put(`/api/watch-series/${series9._id}`, { brandId: garmin._id.toString() });

    expect(res.status).toBe(200);
    expect(res.body.data.brandId).toBe(garmin._id.toString());
  });

  it("refuses to move a record under an inactive parent", async () => {
    const { garmin, series9, put } = await setup();
    await WatchBrand.updateOne({ _id: garmin._id }, { isActive: false });

    const res = await put(`/api/watch-series/${series9._id}`, { brandId: garmin._id.toString() });

    expect(res.status).toBe(404);
  });
});

describe("inactive records", () => {
  it("hides deactivated records from the public but not from admins", async () => {
    const { token, apple, setStatus } = await setup();

    expect((await setStatus(`/api/watch-brands/${apple._id}`, false)).status).toBe(200);

    expect((await api().get(`/api/watch-brands/${apple._id}`)).status).toBe(404);
    expect(
      (await api().get(`/api/watch-brands/${apple._id}?includeInactive=true`).set(bearer(token)))
        .status
    ).toBe(200);

    const publicList = await api().get("/api/watch-brands?includeInactive=true");
    expect(publicList.body.data.map((b) => b.slug)).toEqual(["garmin"]);

    const adminList = await api().get("/api/watch-brands?includeInactive=true").set(bearer(token));
    expect(adminList.body.data.map((b) => b.slug)).toEqual(["apple", "garmin"]);
  });

  it("ignores a stale token on public routes", async () => {
    await setup();

    const res = await api().get("/api/watch-brands").set(bearer("not-a-real-token"));

    expect(res.status).toBe(200);
  });

  it("reactivates a record through PATCH /:id/status", async () => {
    const { model, setStatus } = await setup();

    await setStatus(`/api/watch-models/${model._id}`, false);
    const res = await setStatus(`/api/watch-models/${model._id}`, true);

    expect(res.status).toBe(200);
    expect((await api().get(`/api/watch-models/${model._id}`)).status).toBe(200);
  });
});

describe("GET /api/watch-series/:id/models", () => {
  it("lists the models of a series and 404s for an unknown series", async () => {
    const { series9 } = await setup();

    const res = await api().get(`/api/watch-series/${series9._id}/models`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((m) => m.slug)).toEqual(["s9"]);

    expect((await api().get("/api/watch-series/64b7f0c2a1b2c3d4e5f60718/models")).status).toBe(404);
  });
});

describe("brand compatibility mode", () => {
  it("refuses to leave explicit mode while active mappings exist", async () => {
    const { apple, lug20, put } = await setup();
    const category = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
    const product = await Product.create({
      name: "Tan",
      slug: "tan",
      description: "Leather",
      categoryIds: [category._id],
      images: ["https://example.com/tan.jpg"],
    });
    const variant = await ProductVariant.create({
      productId: product._id,
      sku: "TAN-20",
      price: 249900,
      lugWidthId: lug20._id,
    });
    const mapping = await CompatibilityMapping.create({
      variantId: variant._id,
      watchBrandId: apple._id,
    });

    const refused = await put(`/api/watch-brands/${apple._id}`, { compatibilityMode: "lugWidth" });
    expect(refused.status).toBe(400);

    await CompatibilityMapping.updateOne({ _id: mapping._id }, { isActive: false });

    const allowed = await put(`/api/watch-brands/${apple._id}`, { compatibilityMode: "lugWidth" });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.compatibilityMode).toBe("lugWidth");
  });
});

describe("watch sizes", () => {
  it("sets and clears a size's lug width", async () => {
    const { size, lug22, put } = await setup();

    const set = await put(`/api/watch-sizes/${size._id}`, { lugWidthId: lug22._id.toString() });
    expect(set.status).toBe(200);
    expect(set.body.data.lugWidthId).toBe(lug22._id.toString());

    const cleared = await put(`/api/watch-sizes/${size._id}`, { lugWidthId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.lugWidthId).toBeNull();
  });

  it("rejects an unknown lug width and a duplicate label", async () => {
    const { model, size, put } = await setup();
    await WatchSize.create({ modelId: model._id, label: "41mm" });

    expect(
      (await put(`/api/watch-sizes/${size._id}`, { lugWidthId: "64b7f0c2a1b2c3d4e5f60718" })).status
    ).toBe(404);
    expect((await put(`/api/watch-sizes/${size._id}`, { label: "41mm" })).status).toBe(409);
  });
});

describe("lug widths", () => {
  it("rejects updating to a value that already exists", async () => {
    const { lug20, put } = await setup();

    const res = await put(`/api/lug-widths/${lug20._id}`, { value: 22 });

    expect(res.status).toBe(409);
  });
});
