const { db, api, bearer, createUser } = require("./helpers");
const Category = require("../src/models/Category");
const CompatibilityMapping = require("../src/models/CompatibilityMapping");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const SavedWatch = require("../src/models/SavedWatch");
const WatchBrand = require("../src/models/WatchBrand");
const WatchModel = require("../src/models/WatchModel");
const WatchSeries = require("../src/models/WatchSeries");
const WatchSize = require("../src/models/WatchSize");

beforeAll(db.connect);
afterAll(db.disconnect);

let f;

beforeAll(async () => {
  const leather = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  await Category.create({ name: "Rubber", slug: "rubber", type: "strapType" });
  const [lug20, lug22] = await LugWidth.create([
    { value: 20, unit: "mm", label: "20mm" },
    { value: 22, unit: "mm", label: "22mm" },
  ]);
  const seiko = await WatchBrand.create({ name: "Seiko", slug: "seiko", type: "traditional" });
  const presage = await WatchSeries.create({ brandId: seiko._id, name: "Presage", slug: "presage" });
  const cocktail = await WatchModel.create({ seriesId: presage._id, name: "Cocktail Time", slug: "cocktail-time" });
  await WatchSize.create({ modelId: cocktail._id, label: "40.5mm", lugWidthId: lug20._id });
  const apple = await WatchBrand.create({ name: "Apple", slug: "apple", type: "smart" });
  const s9series = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
  const s9 = await WatchModel.create({ seriesId: s9series._id, name: "Series 9", slug: "series-9" });
  const [, s9size45] = await WatchSize.create([
    { modelId: s9._id, label: "41mm" },
    { modelId: s9._id, label: "45mm" },
  ]);

  const product = (name, extra = {}) =>
    Product.create({ name, slug: name.toLowerCase().replace(/\s+/g, "-"), description: name, categoryIds: [leather._id], images: ["https://example.com/x.jpg"], minPrice: 249900, ...extra });
  const heritage = await product("Heritage Leather", { soldCount: 40 });
  const tropic = await product("Tropic Rubber", { soldCount: 3 });
  const sport = await product("Sport Band");
  const [h20, h22] = await ProductVariant.create([
    { productId: heritage._id, sku: "H-20", price: 249900, stock: 5, lugWidthId: lug20._id },
    { productId: heritage._id, sku: "H-22", price: 249900, stock: 5, lugWidthId: lug22._id },
  ]);
  await ProductVariant.create({ productId: tropic._id, sku: "T-22", price: 179900, stock: 2, lugWidthId: lug22._id });
  const band45 = await ProductVariant.create({ productId: sport._id, sku: "SB-45", price: 199900, stock: 5, fitting: "proprietary" });
  await CompatibilityMapping.create({ variantId: band45._id, watchBrandId: apple._id, watchSeriesId: s9series._id, watchModelId: s9._id, watchSizeId: s9size45._id });

  f = { heritage, tropic, sport, h20, h22, band45 };
});

afterEach(() => SavedWatch.deleteMany({}));

describe("My Watches", () => {
  it("saves catalogue watches and unlisted ones by lug width, with their Find My Strap query", async () => {
    const { token } = await createUser();

    const seiko = await api().post("/api/my-watches").set(bearer(token)).send({ nickname: "Daily", brand: "seiko", series: "presage", model: "cocktail-time", size: "40.5mm" });
    expect(seiko.status).toBe(201);
    expect(seiko.body.data).toMatchObject({
      nickname: "Daily",
      label: "Seiko Presage Cocktail Time 40.5mm",
      lugWidth: { label: "20mm" },
      finder: { brand: "seiko", series: "presage", model: "cocktail-time", size: "40.5mm" },
      available: true,
    });

    const vintage = await api().post("/api/my-watches").set(bearer(token)).send({ lugWidth: "22mm" });
    expect(vintage.body.data).toMatchObject({ label: "Watch with 22mm lugs", finder: { lugWidth: "22mm" } });

    const list = await api().get("/api/my-watches").set(bearer(token));
    expect(list.body.data.map((watch) => watch.label)).toEqual(["Seiko Presage Cocktail Time 40.5mm", "Watch with 22mm lugs"]);
  });

  it("refuses duplicates, unknown watches, a mismatched hierarchy and more than ten", async () => {
    const { token } = await createUser();
    const add = (body) => api().post("/api/my-watches").set(bearer(token)).send(body);

    expect((await add({ brand: "seiko", series: "presage" })).status).toBe(201);
    expect((await add({ brand: "seiko", series: "presage" })).status).toBe(409);
    expect((await add({ brand: "rolex" })).status).toBe(404);
    expect((await add({ brand: "apple", series: "presage" })).status).toBe(404);
    expect((await add({ model: "cocktail-time" })).status).toBe(400);
    expect((await add({})).status).toBe(400);

    for (let n = 0; n < 9; n += 1) await SavedWatch.create({ userId: (await SavedWatch.findOne()).userId, nickname: `w${n}` });
    const eleventh = await add({ lugWidth: "20mm" });
    expect(eleventh.status).toBe(400);
    expect(eleventh.body.message).toBe("You can save up to 10 watches. Remove one first.");
  });

  it("renames and removes only the customer's own watches", async () => {
    const owner = await createUser();
    const other = await createUser();
    const { body } = await api().post("/api/my-watches").set(bearer(owner.token)).send({ brand: "apple" });

    expect((await api().patch(`/api/my-watches/${body.data._id}`).set(bearer(other.token)).send({ nickname: "Mine" })).status).toBe(404);
    const renamed = await api().patch(`/api/my-watches/${body.data._id}`).set(bearer(owner.token)).send({ nickname: "Gym watch" });
    expect(renamed.body.data.nickname).toBe("Gym watch");

    expect((await api().delete(`/api/my-watches/${body.data._id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().delete(`/api/my-watches/${body.data._id}`).set(bearer(owner.token))).status).toBe(200);
    expect(await SavedWatch.countDocuments()).toBe(0);
    expect((await api().get("/api/my-watches")).status).toBe(401);
  });

  it("says whether a strap fits each saved watch", async () => {
    const { token } = await createUser();
    const add = (body) => api().post("/api/my-watches").set(bearer(token)).send(body);
    await add({ brand: "seiko", series: "presage", model: "cocktail-time", size: "40.5mm" });
    await add({ brand: "apple", series: "series-9", model: "series-9", size: "45mm" });
    await add({ brand: "apple", series: "series-9", model: "series-9", size: "41mm" });
    await add({ brand: "seiko" }); // lug width unknown

    const fits = async (variant) =>
      (await api().get(`/api/my-watches/fits?variantId=${variant._id}`).set(bearer(token))).body.data.map((row) => [row.watch.label, row.fits]);

    expect(await fits(f.h20)).toEqual([
      ["Seiko Presage Cocktail Time 40.5mm", true],
      ["Apple Series 9 45mm", false],
      ["Apple Series 9 41mm", false],
      ["Seiko", null],
    ]);
    expect((await fits(f.h22))[0][1]).toBe(false);
    expect((await fits(f.band45)).map(([, fit]) => fit)).toEqual([false, true, false, null]);
  });
});

describe("GET /api/search/suggest", () => {
  const suggest = (q) => api().get(`/api/search/suggest?q=${encodeURIComponent(q)}`);

  it("suggests straps, watches, strap types and lug widths", async () => {
    const leather = await suggest("leather");
    expect(leather.status).toBe(200);
    expect(leather.headers["cache-control"]).toBe("public, max-age=60");
    expect(leather.body.data.products.map((item) => item.name)).toEqual(["Heritage Leather"]);
    expect(leather.body.data.products[0]).toMatchObject({ slug: "heritage-leather", image: "https://example.com/x.jpg", fromPrice: 249900 });
    expect(leather.body.data.categories.map((item) => item.slug)).toEqual(["leather"]);

    const watch = await suggest("seiko cocktail");
    expect(watch.body.data.watches).toEqual([
      { kind: "model", label: "Seiko Presage Cocktail Time", brand: "seiko", series: "presage", model: "cocktail-time" },
    ]);

    const series = await suggest("presage");
    expect(series.body.data.watches.map((item) => item.label)).toEqual(["Seiko Presage", "Seiko Presage Cocktail Time"]);

    const brandAndSeries = await suggest("seiko");
    expect(brandAndSeries.body.data.watches.map((item) => item.kind)).toEqual(["brand", "series", "model"]);

    const brand = await suggest("apple");
    expect(brand.body.data.watches).toContainEqual({ kind: "brand", label: "Apple", brand: "apple", smart: true });

    expect((await suggest("20mm")).body.data.lugWidths).toEqual([{ label: "20mm" }]);
    expect((await suggest("22")).body.data.lugWidths).toEqual([{ label: "22mm" }]);

    // Accents do not matter, and names are not repeated.
    await WatchBrand.create({ name: "Garmin", slug: "garmin", type: "smart" }).then((garmin) =>
      WatchSeries.create({ brandId: garmin._id, name: "fēnix", slug: "fenix" }).then((fenix) => WatchModel.create({ seriesId: fenix._id, name: "fēnix 7", slug: "fenix-7" }))
    );
    expect((await suggest("garmin fenix 7")).body.data.watches.map((item) => item.label)).toEqual(["Garmin fēnix 7"]);
  });

  it("puts best sellers first, ignores regex characters and checks the length", async () => {
    await Product.create({ name: "Heritage Lite", slug: "heritage-lite", description: "x", categoryIds: [(await Category.findOne())._id], images: ["https://example.com/y.jpg"], soldCount: 1 });
    expect((await suggest("heritage")).body.data.products.map((item) => item.name)).toEqual(["Heritage Leather", "Heritage Lite"]);
    expect((await suggest(".*")).body.data.products).toEqual([]);
    // C39: a misspelt word is corrected.
    const corrected = (await suggest("heritaje")).body.data;
    expect(corrected.didYouMean).toBe("heritage");
    expect(corrected.products.map((item) => item.name)).toEqual(["Heritage Leather", "Heritage Lite"]);
    expect(corrected.query).toBe("heritaje");
    expect((await suggest("a")).status).toBe(400);
    expect((await suggest("x".repeat(61))).status).toBe(400);
  });
});

describe("GET /api/products?ids=", () => {
  it("returns just those products (for Recently viewed)", async () => {
    const res = await api().get(`/api/products?ids=${f.tropic._id},${f.heritage._id}&limit=24`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((item) => item.name).sort()).toEqual(["Heritage Leather", "Tropic Rubber"]);
    expect((await api().get("/api/products?ids=nope")).status).toBe(400);
  });
});
