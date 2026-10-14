const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const Payment = require("../src/models/Payment");
const Order = require("../src/models/Order");
const User = require("../src/models/User");
const Coupon = require("../src/models/Coupon");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const indexNames = async (Model) => (await Model.collection.indexes()).map((index) => index.name);

/** The index names a query's winning plan reads. */
const indexesUsed = (plan) => {
  const names = [];
  const walk = (stage) => {
    if (!stage) return;
    if (stage.indexName) names.push(stage.indexName);
    walk(stage.inputStage);
    (stage.inputStages || []).forEach(walk);
  };
  walk(plan.queryPlanner.winningPlan);
  return names;
};

describe("indexes (C32)", () => {
  it("drops the indexes no query used and adds the ones the lists need", async () => {
    expect(await indexNames(Product)).not.toContain("isActive_1_minPrice_1");
    expect(await indexNames(Product)).not.toContain("isActive_1_soldCount_-1");
    expect(await indexNames(Product)).not.toContain("isActive_1_createdAt_-1");
    expect(await indexNames(Payment)).not.toContain("userId_1_createdAt_-1");

    expect(await indexNames(ProductVariant)).toContain("stock_1_sku_1");
    expect(await indexNames(User)).toContain("createdAt_-1__id_-1");
    expect(await indexNames(Coupon)).toContain("createdAt_-1");
  });

  it("lists stock lowest first from the index", async () => {
    await seedShop();
    const plan = await ProductVariant.find({ stock: { $lte: 0 } }).sort({ stock: 1, sku: 1 }).limit(10).explain("queryPlanner");
    expect(indexesUsed(plan)).toContain("stock_1_sku_1");
  });

  it("finds an order by the start of its number through the unique index, and by other text as before", async () => {
    const shop = await seedShop();
    const buyer = await shopper([[shop.tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    const { token } = await admin();
    const search = (text) => api().get("/api/orders").set(bearer(token)).query({ search: text });

    const prefix = order.orderNumber.slice(0, 9).toLowerCase(); // "ws-261014"
    expect((await search(prefix)).body.data.map((item) => item.orderNumber)).toEqual([order.orderNumber]);
    expect((await search(order.orderNumber.replace("WS-", "ws"))).body.data).toHaveLength(1);
    expect((await search(order.orderNumber.slice(-4))).body.data).toHaveLength(1);
    expect((await search("Test User")).body.data).toHaveLength(1);
    expect((await search("WS-9")).body.data).toEqual([]);

    const plan = await Order.find({ orderNumber: new RegExp(`^${order.orderNumber.slice(0, 9)}`) }).explain("queryPlanner");
    expect(indexesUsed(plan)).toContain("orderNumber_1");
  });
});
