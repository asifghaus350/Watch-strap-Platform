const { db, api } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchMaker = require("../src/models/WatchMaker");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");
const CompatibilityMapping = require("../src/models/CompatibilityMapping");
const LugWidth = require("../src/models/LugWidth");
const Order = require("../src/models/Order");
const { estimateDelivery } = require("../src/modules/shipping/delivery.service");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");

beforeAll(db.connect);
afterEach(async () => {
  await settleOrderUpdates();
  await db.clear();
});
afterAll(db.disconnect);

let counter = 0;
const addWatch = async (maker, { name, condition = "new", watch = {}, variants, ...fields }) => {
  counter += 1;
  const product = await Product.create({
    kind: "watch",
    condition,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    description: `${name} description`,
    images: [`https://example.com/w${counter}.png`],
    categoryIds: [],
    ...fields,
    watch: { makerId: maker._id, gender: "men", movement: "quartz", caseSizeMm: 40, strapMaterial: "metal", ...watch, vintage: condition === "vintage" ? { grade: "good" } : null },
  });
  const created = await ProductVariant.create(variants.map((variant, index) => ({ productId: product._id, productKind: "watch", sku: `PW${counter}-${index}`, ...variant })));
  return { product, variants: created };
};

/** Monday 19 Oct 2026, the given time in India (UTC+5:30). */
const ist = (day, hour, minute = 0) => new Date(Date.UTC(2026, 9, day, hour - 5, minute - 30));

describe("Delivery estimate by PIN (M11 Part 3)", () => {
  it("leaves the same working day before 2 pm and counts working days by zone", () => {
    // Monday morning, Bengaluru (metro): out today, 2 to 3 working days.
    expect(estimateDelivery("560001", ist(19, 10))).toEqual({
      pin: "560001",
      zone: "metro",
      zoneLabel: "Metro",
      dispatchOn: "2026-10-19",
      deliveryDays: { min: 2, max: 3 },
      deliverFrom: "2026-10-21",
      deliverBy: "2026-10-22",
    });
    // Saturday afternoon: nothing leaves on Sunday, so Monday; Sundays skipped when counting.
    const late = estimateDelivery("302001", ist(24, 15));
    expect(late).toMatchObject({ zone: "standard", dispatchOn: "2026-10-26", deliverFrom: "2026-10-29", deliverBy: "2026-10-31" });
    // Remote areas: 5 to 8 working days.
    expect(estimateDelivery("190001", ist(19, 9))).toMatchObject({ zone: "remote", deliverFrom: "2026-10-24", deliverBy: "2026-10-28" });
    expect(estimateDelivery("744101", ist(19, 9)).zone).toBe("remote");
  });

  it("answers over the API and refuses what is not a PIN", async () => {
    const res = await api().get("/api/delivery/estimate?pin=110001");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ pin: "110001", zone: "metro", deliveryDays: { min: 2, max: 3 } });
    for (const pin of ["01234", "012345", "1100011", "abcdef"]) {
      const bad = await api().get(`/api/delivery/estimate?pin=${pin}`);
      expect(bad.status).toBe(400);
      expect(JSON.stringify(bad.body)).toMatch(/6-digit PIN/);
    }
  });
});

describe("Watch page (M11 Part 3)", () => {
  it("lists straps of the watch's lug width that are in stock, best sellers first, with the fitting variant", async () => {
    const { product: strap, tan } = await seedShop();
    const lug20 = await LugWidth.findOne({ value: 20 });
    const titan = await WatchMaker.create({ name: "Titan", slug: "titan", isAuthorised: true });
    await addWatch(titan, { name: "Titan Neo", watch: { lugWidthId: lug20._id }, variants: [{ dialColour: "blue", price: 549500, stock: 3 }] });
    await addWatch(titan, { name: "Titan No Lug", variants: [{ dialColour: "black", price: 449500, stock: 3 }] });

    const res = await api().get("/api/reborn/watches/titan-neo");
    expect(res.status).toBe(200);
    expect(res.body.data.straps).toMatchObject({ total: 1, lugWidth: { label: "20mm" }, link: "/shop?lugWidth=20mm" });
    expect(res.body.data.straps.items[0]).toMatchObject({ name: "Classic Tan", slug: strap.slug, inStock: true });
    expect(res.body.data.straps.items[0].matchingVariantIds.map(String)).toContain(String(tan._id));
    // Recommended: the other watch, never itself; nothing bought with it yet.
    expect(res.body.data.recommended.map((watch) => watch.name)).toEqual(["Titan No Lug"]);
    expect(res.body.data.alsoBought).toEqual({ watches: [], straps: [] });
    expect(res.body.data.boughtThisWeek).toBeNull();

    // No lug width and no finder model: nothing to match straps on.
    expect((await api().get("/api/reborn/watches/titan-no-lug")).body.data.straps).toBeNull();
  });

  it("uses a smartwatch model's mapped straps and links to Find My Strap", async () => {
    const { product: strap, black } = await seedShop();
    const brand = await WatchBrand.create({ name: "Apple", slug: "apple", type: "smart" });
    const series = await WatchSeries.create({ name: "Series 9", slug: "series-9", brandId: brand._id });
    const model = await WatchModel.create({ name: "Series 9", slug: "series-9", seriesId: series._id });
    await CompatibilityMapping.create({ variantId: black._id, watchBrandId: brand._id, watchSeriesId: series._id, watchModelId: model._id });
    const maker = await WatchMaker.create({ name: "Fastrack", slug: "fastrack", isAuthorised: true });
    await addWatch(maker, { name: "Smart X1", watch: { movement: "smart", watchModelId: model._id }, variants: [{ dialColour: "black", price: 239900, stock: 2 }] });

    const { straps } = (await api().get("/api/reborn/watches/smart-x1")).body.data;
    expect(brand.compatibilityMode).toBe("explicit");
    expect(straps).toMatchObject({ total: 1, link: "/find-my-strap?brand=apple&series=series-9&model=series-9" });
    expect(straps.items[0]).toMatchObject({ slug: strap.slug });
    expect(straps.items[0].matchingVariantIds.map(String)).toEqual([String(black._id)]);
  });

  it("buys a watch and a strap that fits in one order, then shows what was bought with it", async () => {
    const { tan } = await seedShop();
    const lug20 = await LugWidth.findOne({ value: 20 });
    const titan = await WatchMaker.create({ name: "Titan", slug: "titan", isAuthorised: true });
    const { variants } = await addWatch(titan, { name: "Titan Neo", watch: { lugWidthId: lug20._id }, variants: [{ dialColour: "blue", price: 549500, stock: 3 }] });

    const { token, placeOrder } = await shopper([
      [variants[0], 1],
      [tan, 1],
    ]);
    const cart = await api().get("/api/cart").set({ Authorization: `Bearer ${token}` });
    const lines = cart.body.data.items;
    expect(lines.find((line) => line.sku === variants[0].sku)).toMatchObject({ kind: "watch", color: { name: "Blue dial", hexCode: "#2F5FA0" }, unitPrice: 549500 });
    expect(lines.find((line) => line.sku === "CT-TAN")).toMatchObject({ kind: "strap" });

    const order = await placeOrder();
    expect(order.status).toBe(201);
    const saved = await Order.findById(order.body.data._id).lean();
    expect(saved.items.map((item) => [item.sku, item.kind, item.variantName])).toEqual(
      expect.arrayContaining([
        [variants[0].sku, "watch", "Blue dial"],
        ["CT-TAN", "strap", "20mm"],
      ])
    );
    expect(saved.total).toBe(549500 + 99900);

    const page = (await api().get("/api/reborn/watches/titan-neo")).body.data;
    expect(page.alsoBought.straps.map((item) => item.name)).toEqual(["Classic Tan"]);
    expect(page.alsoBought.watches).toEqual([]);
  });
});
