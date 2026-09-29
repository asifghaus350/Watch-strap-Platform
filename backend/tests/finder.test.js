const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const Material = require("../src/models/Material");
const Color = require("../src/models/Color");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const CompatibilityMapping = require("../src/models/CompatibilityMapping");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");
const WatchSize = require("../src/models/WatchSize");

beforeAll(db.connect);
afterAll(db.disconnect);

let f; // fixture

const product = (name, category, extra = {}) =>
  Product.create({
    name,
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    description: `${name} strap`,
    categoryIds: [category._id],
    images: [`https://example.com/${name}.jpg`],
    ...extra,
  });

const variant = (productDoc, sku, lugWidth, extra = {}) =>
  ProductVariant.create({
    productId: productDoc._id,
    sku,
    price: 249900,
    stock: 5,
    lugWidthId: lugWidth ? lugWidth._id : undefined,
    ...extra,
  });

beforeAll(async () => {
  const [leather, rubber] = await Category.create([
    { name: "Leather", slug: "leather", type: "strapType" },
    { name: "Rubber", slug: "rubber", type: "strapType" },
  ]);
  const [leatherMat, fkm] = await Material.create([
    { name: "Leather", slug: "leather" },
    { name: "FKM Rubber", slug: "fkm" },
  ]);
  const [tan, black] = await Color.create([
    { name: "Tan", slug: "tan" },
    { name: "Black", slug: "black" },
  ]);
  const [lug18, lug20, lug22] = await LugWidth.create([
    { value: 18, unit: "mm", label: "18mm" },
    { value: 20, unit: "mm", label: "20mm" },
    { value: 22, unit: "mm", label: "22mm" },
  ]);

  // Traditional: Seiko, matched by lug width
  const seiko = await WatchBrand.create({ name: "Seiko", slug: "seiko", type: "traditional" });
  const presage = await WatchSeries.create({ brandId: seiko._id, name: "Presage", slug: "presage" });
  const cocktail = await WatchModel.create({
    seriesId: presage._id,
    name: "Cocktail Time",
    slug: "cocktail-time",
  });
  await WatchSize.create([
    { modelId: cocktail._id, label: "40mm", lugWidthId: lug20._id },
    { modelId: cocktail._id, label: "42mm" }, // lug width unknown
  ]);
  const seiko5 = await WatchSeries.create({ brandId: seiko._id, name: "Seiko 5", slug: "seiko-5" });
  const srpd = await WatchModel.create({ seriesId: seiko5._id, name: "SRPD", slug: "srpd" });
  await WatchSize.create({ modelId: srpd._id, label: "42.5mm", lugWidthId: lug22._id });

  // Smart: Apple, matched by explicit mappings
  const apple = await WatchBrand.create({ name: "Apple", slug: "apple", type: "smart" });
  const series9 = await WatchSeries.create({ brandId: apple._id, name: "Series 9", slug: "series-9" });
  const s9 = await WatchModel.create({ seriesId: series9._id, name: "Series 9", slug: "s9" });
  const [s9size41, s9size45] = await WatchSize.create([
    { modelId: s9._id, label: "41mm" },
    { modelId: s9._id, label: "45mm" },
  ]);
  const ultra = await WatchSeries.create({ brandId: apple._id, name: "Ultra", slug: "ultra" });

  // Traditional straps
  const classic = await product("Classic Leather", leather);
  const v1 = await variant(classic, "CL-20-TAN", lug20, { materialId: leatherMat._id, colorId: tan._id });
  const v2 = await variant(classic, "CL-20-BLK", lug20, {
    materialId: leatherMat._id,
    colorId: black._id,
    price: 199900,
    stock: 0,
  });
  const v3 = await variant(classic, "CL-22-TAN", lug22, { materialId: leatherMat._id });

  const diver = await product("Rubber Diver", rubber);
  const v4 = await variant(diver, "RD-20", lug20, {
    materialId: fkm._id,
    colorId: black._id,
    price: 299900,
    stock: 2,
  });

  const hidden = await product("Hidden Product", leather, { isActive: false });
  await variant(hidden, "HID-20", lug20);

  const retired = await product("Retired Variant", leather);
  await variant(retired, "RET-20", lug20, { isActive: false });

  // Apple straps: proprietary connector, no lug width, except AL-ULTRA
  // which records a 22mm width to prove proprietary straps never match by it.
  const appleStrap = await product("Apple Leather", leather);
  const proprietary = { fitting: "proprietary" };
  const [av1, av2, av3, av4] = await Promise.all([
    variant(appleStrap, "AL-MODEL", null, { ...proprietary, price: 349900 }),
    variant(appleStrap, "AL-SIZE45", null, { ...proprietary, price: 359900 }),
    variant(appleStrap, "AL-BRAND", null, { ...proprietary, price: 369900 }),
    variant(appleStrap, "AL-ULTRA", lug22, { ...proprietary, price: 379900 }),
  ]);

  await CompatibilityMapping.create([
    { variantId: av1._id, watchBrandId: apple._id, watchSeriesId: series9._id, watchModelId: s9._id },
    {
      variantId: av2._id,
      watchBrandId: apple._id,
      watchSeriesId: series9._id,
      watchModelId: s9._id,
      watchSizeId: s9size45._id,
    },
    { variantId: av3._id, watchBrandId: apple._id },
    { variantId: av4._id, watchBrandId: apple._id, watchSeriesId: ultra._id },
  ]);

  f = { lug18, lug20, apple, seiko, s9, s9size41, ultra, classic, diver, v1, v2, v3, v4, av1, av2, av3, av4 };
});

const search = (query) => api().get(`/api/compatibility/search?${query}`);

const ids = (res) => res.body.data.items.map((item) => item.slug).sort();

describe("Find My Strap: lug-width mode (traditional watches)", () => {
  it("matches every active strap with the size's lug width", async () => {
    const res = await search("brand=seiko&series=presage&model=cocktail-time&size=40mm");

    expect(res.status).toBe(200);
    expect(res.body.data.mode).toBe("lugWidth");
    expect(res.body.data.resolved.lugWidth.label).toBe("20mm");
    expect(ids(res)).toEqual(["classic-leather", "rubber-diver"]);
  });

  it("groups variants into one card with the lowest price and stock status", async () => {
    const res = await search("lugWidth=20mm");
    const classic = res.body.data.items.find((item) => item.slug === "classic-leather");

    expect(classic.fromPrice).toBe(199900);
    expect(classic.inStock).toBe(true);
    expect(classic.matchingVariantIds.sort()).toEqual([f.v1._id, f.v2._id].map(String).sort());
  });

  it("shows out-of-stock straps unless inStock=true", async () => {
    const res = await search("lugWidth=20mm&inStock=true");
    const classic = res.body.data.items.find((item) => item.slug === "classic-leather");

    expect(classic.matchingVariantIds).toEqual([String(f.v1._id)]);
    expect(classic.fromPrice).toBe(249900);
  });

  it("accepts a plain number as the lug width", async () => {
    expect(ids(await search("lugWidth=20"))).toEqual(["classic-leather", "rubber-diver"]);
  });

  it("uses the model's only lug width when no size is chosen", async () => {
    const res = await search("brand=seiko&series=seiko-5&model=srpd");

    expect(res.body.data.resolved.lugWidth.label).toBe("22mm");
    // Apple Leather has a 22mm variant too, but it is proprietary.
    expect(ids(res)).toEqual(["classic-leather"]);
  });

  it("asks for a lug width when the size's lug width is unknown", async () => {
    const res = await search("brand=seiko&series=presage&model=cocktail-time&size=42mm");

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lug width/i);
  });

  it("suggests nearby in-stock widths when nothing matches", async () => {
    const res = await search("lugWidth=18mm");

    expect(res.body.data.items).toHaveLength(0);
    expect(res.body.data.suggestions.map((s) => s.label)).toEqual(["20mm"]);
  });
});

describe("Find My Strap: explicit mode (Apple Watch)", () => {
  it("matches size, model and brand-level mappings but not other series", async () => {
    const res = await search("brand=apple&series=series-9&model=s9&size=45mm");

    expect(res.body.data.mode).toBe("explicit");
    const [card] = res.body.data.items;
    expect(card.matchingVariantIds.sort()).toEqual(
      [f.av1._id, f.av2._id, f.av3._id].map(String).sort()
    );
  });

  it("excludes a mapping made for a different size", async () => {
    const res = await search("brand=apple&series=series-9&model=s9&size=41mm");
    const [card] = res.body.data.items;

    expect(card.matchingVariantIds.sort()).toEqual([f.av1._id, f.av3._id].map(String).sort());
  });

  it("shows every Apple strap when only the brand is chosen", async () => {
    const res = await search("brand=apple");
    const [card] = res.body.data.items;

    expect(card.matchingVariantIds).toHaveLength(4);
  });
});

describe("Find My Strap: preferences, sorting, paging, errors", () => {
  it.each([
    ["material=fkm", ["rubber-diver"]],
    ["color=tan", ["classic-leather"]],
    ["strapType=leather", ["classic-leather"]],
    ["maxPrice=2500", ["classic-leather"]],
    ["minPrice=2600", ["rubber-diver"]],
  ])("narrows results with %s", async (filter, expected) => {
    expect(ids(await search(`lugWidth=20mm&${filter}`))).toEqual(expected);
  });

  it("never widens results beyond compatibility", async () => {
    // Classic Leather has a tan 22mm variant, which must not appear for 20mm.
    const res = await search("lugWidth=20mm&color=tan");
    const [card] = res.body.data.items;

    expect(card.matchingVariantIds).toEqual([String(f.v1._id)]);
  });

  it("sorts by price and paginates by product", async () => {
    const sorted = await search("lugWidth=20mm&sort=price_desc");
    expect(sorted.body.data.items.map((item) => item.slug)).toEqual(["rubber-diver", "classic-leather"]);

    const page2 = await search("lugWidth=20mm&sort=price_desc&limit=1&page=2");
    expect(page2.body.data.items.map((item) => item.slug)).toEqual(["classic-leather"]);
    expect(page2.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  it.each([
    ["", 400],
    ["series=presage", 400],
    ["brand=casio", 404],
    ["brand=seiko&series=series-9", 404], // Apple's series under Seiko
    ["lugWidth=20mm&material=gold", 404],
    ["lugWidth=abc", 400],
  ])("rejects '%s' with %i", async (query, status) => {
    expect((await search(query)).status).toBe(status);
  });
});

describe("GET /api/product-variants/:id/compatibility", () => {
  it("gives a standard strap's lug width", async () => {
    const res = await api().get(`/api/product-variants/${f.v1._id}/compatibility`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ fitting: "standard", watches: [] });
    expect(res.body.data.lugWidth.label).toBe("20mm");
  });

  it("lists a proprietary strap's mapped watches with their scope", async () => {
    const res = await api().get(`/api/product-variants/${f.av1._id}/compatibility`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ fitting: "proprietary", lugWidth: null });
    expect(res.body.data.watches).toEqual([
      expect.objectContaining({
        scope: "model",
        brand: expect.objectContaining({ slug: "apple" }),
        model: expect.objectContaining({ slug: "s9" }),
        size: null,
      }),
    ]);
  });

  it("hides watches that have been deactivated", async () => {
    await WatchModel.updateOne({ _id: f.s9._id }, { isActive: false });

    const res = await api().get(`/api/product-variants/${f.av1._id}/compatibility`);
    expect(res.body.data.watches).toEqual([]);

    await WatchModel.updateOne({ _id: f.s9._id }, { isActive: true });
  });
});

describe("POST /api/compatibility/mappings/bulk", () => {
  it("creates new mappings and skips existing ones", async () => {
    const { token } = await createAdmin();

    const res = await api()
      .post("/api/compatibility/mappings/bulk")
      .set(bearer(token))
      .send({
        mappings: [
          { variantId: f.av3._id, watchBrandId: f.apple._id }, // exists
          { variantId: f.av4._id, watchBrandId: f.apple._id }, // new
          { variantId: f.av4._id, watchBrandId: f.apple._id }, // repeated in request
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ createdCount: 1, skippedCount: 2 });
  });

  it("writes nothing when any entry is invalid", async () => {
    const { token } = await createAdmin();
    const before = await CompatibilityMapping.countDocuments();

    const res = await api()
      .post("/api/compatibility/mappings/bulk")
      .set(bearer(token))
      .send({
        mappings: [
          { variantId: f.av1._id, watchBrandId: f.apple._id, watchSeriesId: f.ultra._id },
          { variantId: f.v1._id, watchBrandId: f.seiko._id }, // Seiko matches by lug width
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/^Mapping 2/);
    expect(await CompatibilityMapping.countDocuments()).toBe(before);
  });
});
