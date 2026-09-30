const { db } = require("./helpers");
const { seedShop, coupon, shopper, admin, stockOf } = require("./shopFixtures");
const Order = require("../src/models/Order");
const Payment = require("../src/models/Payment");
const Coupon = require("../src/models/Coupon");
const Cart = require("../src/models/Cart");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const inventoryService = require("../src/modules/inventory/inventory.service");
const { supportsTransactions } = require("../src/utils/atomic");

// A standalone server, like a plain local mongod: no transactions, so
// checkout must undo its own steps when something fails.
beforeAll(db.connect);
afterEach(() => {
  jest.restoreAllMocks();
  return db.clear();
});
afterAll(db.disconnect);

it("runs on a database without transactions", async () => {
  expect(await supportsTransactions()).toBe(false);
});

it("places and cancels an order without transactions", async () => {
  const { tan } = await seedShop();
  const { placeOrder } = await shopper([[tan, 2]]);
  const { setStatus } = await admin();

  const placed = await placeOrder();
  expect(placed.status).toBe(201);
  expect(await stockOf(tan)).toBe(3);

  const cancelled = await setStatus(placed.body.data._id, "cancelled");
  expect(cancelled.body.data.orderStatus).toBe("cancelled");
  expect(await stockOf(tan)).toBe(5);
});

it("undoes every step when checkout fails half-way", async () => {
  const { tan, black } = await seedShop();
  await coupon();
  const { user, placeOrder } = await shopper([[tan, 2], [black, 1]]);

  // Stock is taken, the coupon counted and the order written; then saving
  // the payment record fails.
  jest.spyOn(Payment, "create").mockRejectedValueOnce(new Error("Simulated database failure"));

  const res = await placeOrder({ couponCode: "SAVE10" });

  expect(res.status).toBe(500);
  expect(await stockOf(tan)).toBe(5);
  expect(await stockOf(black)).toBe(20);
  expect(await InventoryTransaction.countDocuments()).toBe(0);
  expect(await Order.countDocuments()).toBe(0);
  expect(await Payment.countDocuments()).toBe(0);
  expect((await Coupon.findOne({ code: "SAVE10" })).usedCount).toBe(0);
  expect((await Cart.findOne({ userId: user._id })).items).toHaveLength(2);
});

it("puts the first line's stock back when a later line has sold out", async () => {
  const { tan, black } = await seedShop();
  const { placeOrder } = await shopper([[tan, 2], [black, 1]]);

  // Someone else buys the last black strap between pricing and stock-taking.
  const realTake = inventoryService.takeForOrder;
  jest.spyOn(inventoryService, "takeForOrder").mockImplementation(async (line, onRollback) => {
    if (String(line.variantId) === String(black._id)) {
      await require("../src/models/ProductVariant").updateOne({ _id: black._id }, { stock: 0 });
    }
    return realTake(line, onRollback);
  });

  const res = await placeOrder();

  expect(res.status).toBe(409);
  expect(res.body.message).toMatch(/sold out while you were checking out/);
  expect(await stockOf(tan)).toBe(5);
  expect(await InventoryTransaction.countDocuments()).toBe(0);
});
