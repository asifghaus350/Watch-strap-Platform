const mongoose = require("mongoose");
const { db, api } = require("./helpers");
const { seedDatabase } = require("../seed/seedDatabase");
const Order = require("../src/models/Order");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const Review = require("../src/models/Review");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const LugWidth = require("../src/models/LugWidth");
const Material = require("../src/models/Material");
const Color = require("../src/models/Color");
const WatchBrand = require("../src/models/WatchBrand");

beforeAll(db.connect);
afterAll(db.disconnect);

let summary;

beforeAll(async () => {
  summary = await seedDatabase();
});

const search = (query) => api().get(`/api/compatibility/search?${query}`);
const slugs = (res) => res.body.data.items.map((item) => item.slug);

describe("seed data", () => {
  it("creates the demo catalog the spec asks for", async () => {
    expect(summary).toMatchObject({
      users: 5,
      // Watch Reborn (M11).
      watchMakers: 8,
      newWatches: 30,
      vintageWatches: 8,
      watchVariants: 62,
      promoTiles: 4,
      watchBrands: 8,
      products: 24,
      variants: 110,
    });
    expect(summary.mappings).toBeGreaterThan(0);

    const perProduct = await ProductVariant.aggregate([{ $match: { productKind: { $ne: "watch" } } }, { $group: { _id: "$productId", count: { $sum: 1 } } }]);
    expect(perProduct).toHaveLength(24);

    // Watch Reborn: every vintage watch is one piece; each watch has a maker and its specs.
    const vintage = await Product.find({ kind: "watch", condition: "vintage" }).lean();
    expect(vintage).toHaveLength(8);
    for (const watch of vintage) {
      expect(watch.watch.vintage.grade).toBeTruthy();
      const pieces = await ProductVariant.find({ productId: watch._id }).lean();
      expect(pieces).toHaveLength(1);
      expect(pieces[0].stock).toBeLessThanOrEqual(1);
    }
    expect(await Product.countDocuments({ kind: "watch", "watch.makerId": null })).toBe(0);
    for (const { count } of perProduct) {
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(6);
    }
    expect(await LugWidth.countDocuments()).toBe(7);
    expect(await Material.countDocuments()).toBe(5);
    expect(await Color.countDocuments()).toBe(10);
    const brands = await WatchBrand.find().lean();
    expect(brands.filter((brand) => brand.type === "smart")).toHaveLength(4);
    expect(brands.filter((brand) => brand.type === "traditional")).toHaveLength(4);
  });

  it("creates coupons and demo orders across the lifecycle", async () => {
    expect(summary).toMatchObject({ coupons: 3, orders: 9, promotions: 5, bundles: 2, pages: 10, posts: 3, faqs: 12, galleryPhotos: 3, supportRequests: 2, subscribers: 3, stockAlerts: 1 });

    const orders = await Order.find().sort({ createdAt: 1 }).lean();
    expect(orders.map((order) => [order.orderStatus, order.paymentStatus])).toEqual([
      ["delivered", "paid"],
      ["delivered", "paid"],
      ["delivered", "paid"],
      ["delivered", "paid"],
      ["delivered", "paid"],
      ["cancelled", "pending"],
      ["shipped", "paid"],
      ["confirmed", "pending"],
      ["pending", "pending"],
    ]);
    expect(orders[7]).toMatchObject({ couponCode: "WELCOME10" });
    expect(orders[7].discount).toBeGreaterThan(0);
    for (const order of orders) expect(order.orderNumber).toMatch(/^WS-\d{6}-\d{4}$/);
    expect(new Set(orders.map((order) => order.orderNumber)).size).toBe(9);

    // Every sale and cancellation is in the stock ledger.
    // 13 from the demo orders, 1 for the sold vintage piece (Watch Reborn).
    expect(await InventoryTransaction.countDocuments({ type: "sale" })).toBe(14);
    expect(await InventoryTransaction.countDocuments({ type: "cancellation" })).toBe(1);
    // Every variant that started with stock has an opening-stock row.
    expect(await InventoryTransaction.countDocuments({ type: "restock", reason: "Opening stock" })).toBeGreaterThan(70);
  });

  it("rates products only from approved, verified reviews", async () => {
    expect(summary.reviews).toBe(8);
    expect(await Review.countDocuments({ status: "approved" })).toBe(6);
    expect(await Review.countDocuments({ status: "pending" })).toBe(1);
    expect(await Review.countDocuments({ status: "rejected" })).toBe(1);

    // Every review belongs to a delivered order of its author.
    for (const review of await Review.find().lean()) {
      const order = await Order.findById(review.orderId).lean();
      expect(order).toMatchObject({ orderStatus: "delivered" });
      expect(String(order.userId)).toBe(String(review.userId));
    }

    const rated = await Product.find({ ratingCount: { $gt: 0 } }).lean();
    expect(rated.reduce((sum, product) => sum + product.ratingCount, 0)).toBe(6);
    for (const product of rated) {
      const approved = await Review.find({ productId: product._id, status: "approved" }).lean();
      const average = approved.reduce((sum, review) => sum + review.rating, 0) / approved.length;
      expect(product.ratingAvg).toBe(Math.round(average * 10) / 10);
    }
    expect(await Product.countDocuments({ ratingCount: 0, ratingAvg: { $ne: 0 } })).toBe(0);
  });

  it("can be run twice (wipes before inserting)", async () => {
    // Collections the seed never fills are emptied too.
    const StoreSettings = require("../src/models/StoreSettings");
    const ActivityLog = require("../src/models/ActivityLog");
    await StoreSettings.create({ storeName: "Old name" });
    await ActivityLog.create({ actorId: new mongoose.Types.ObjectId(), action: "coupon.create", entityType: "coupon", summary: "Created coupon OLD" });

    const again = await seedDatabase();
    expect(await StoreSettings.countDocuments()).toBe(0);
    expect(await ActivityLog.countDocuments()).toBe(0);
    expect(again.products).toBe(24);

    const res = await api().get("/api/products?limit=50");
    expect(res.body.meta.total).toBe(24);
  });

  it("lets the demo admin log in", async () => {
    const res = await api()
      .post("/api/auth/login")
      .send({ email: "admin@watchstrap.local", password: "Admin@12345" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("admin");
  });
});

// M1 exit criterion: Find My Strap works for a smartwatch and a traditional watch.
describe("Find My Strap on seed data", () => {
  it("Apple Watch Series 9 45mm gets only the large Apple bands", async () => {
    const res = await search("brand=apple&series=series-9&model=series-9&size=45mm");

    expect(res.status).toBe(200);
    expect(res.body.data.mode).toBe("explicit");
    expect(slugs(res).sort()).toEqual(["apple-watch-leather-link", "apple-watch-sport-rubber"]);
    for (const item of res.body.data.items) {
      expect(item.matchingVariantIds).toHaveLength(2); // one L variant per colour
    }
  });

  it("Seiko Cocktail Time gets standard 20mm straps and no Apple bands", async () => {
    const res = await search("brand=seiko&series=presage&model=cocktail-time&size=40.5mm&limit=50");

    expect(res.status).toBe(200);
    expect(res.body.data.mode).toBe("lugWidth");
    expect(res.body.data.resolved.lugWidth.label).toBe("20mm");
    expect(slugs(res)).not.toContain("apple-watch-leather-link");
    expect(slugs(res)).toContain("heritage-full-grain-leather");
    expect(res.body.meta.total).toBe(18); // every standard family except Slim Dress and Petite Nylon Loop (16–19mm)
  });

  it("Samsung (smart, lug-width mode) gets standard 20mm straps", async () => {
    const res = await search("brand=samsung&series=galaxy-watch&model=galaxy-watch6&size=44mm&limit=50");

    expect(res.body.data.mode).toBe("lugWidth");
    expect(res.body.meta.total).toBe(18);
  });

  it("Garmin Venu 3 gets its mapped 22mm standard straps", async () => {
    const res = await search("brand=garmin&series=venu&model=venu-3");

    expect(res.body.data.mode).toBe("explicit");
    expect(slugs(res).sort()).toEqual(["diver-fkm-rubber", "single-pass-nylon", "tropic-rubber"]);
  });
});
