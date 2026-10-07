const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, coupon, shopper, admin, stockOf } = require("./shopFixtures");
const Order = require("../src/models/Order");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const Coupon = require("../src/models/Coupon");
const Cart = require("../src/models/Cart");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const storeDefaults = require("../src/config/storeDefaults");
const { supportsTransactions } = require("../src/utils/atomic");

// A replica set, like MongoDB Atlas: checkout runs in real transactions.
beforeAll(db.connectReplSet);
afterEach(db.clear);
afterAll(db.disconnect);

const DAY = 24 * 60 * 60 * 1000;

it("runs on a database that supports transactions", async () => {
  expect(await supportsTransactions()).toBe(true);
});

describe("coupons at checkout", () => {
  const quote = (token, couponCode) => api().post("/api/coupons/validate").set(bearer(token)).send({ code: couponCode });

  it("applies a percentage coupon capped at maximumDiscount", async () => {
    const { tan, black } = await seedShop();
    await coupon({ maximumDiscount: 20000 }); // 10%, at most ₹200
    const { token } = await shopper([[tan, 1], [black, 2]]); // ₹3,997

    const res = await quote(token, " save10 ");

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toMatchObject({
      subtotal: 399700,
      discount: 20000,
      shipping: 0,
      total: 379700,
      coupon: { code: "SAVE10" },
    });
  });

  it("caps a fixed discount at the subtotal and charges shipping on the discounted amount", async () => {
    const { tan } = await seedShop();
    await coupon({ code: "FLAT150", discountType: "fixed", discountValue: 150000 });
    const { token } = await shopper([[tan, 1]]);

    const res = await quote(token, "FLAT150");

    expect(res.body.data.summary).toMatchObject({ subtotal: 99900, discount: 99900, shipping: 0, total: 0 });
  });

  it("explains why a coupon cannot be used", async () => {
    const { tan } = await seedShop();
    const now = Date.now();
    await Coupon.create([
      { code: "OLD", discountType: "fixed", discountValue: 100, endAt: new Date(now - DAY), startAt: new Date(now - 2 * DAY) },
      { code: "SOON", discountType: "fixed", discountValue: 100, startAt: new Date(now + DAY) },
      { code: "GONE", discountType: "fixed", discountValue: 100, usageLimit: 1, usedCount: 1 },
      { code: "BIG", discountType: "fixed", discountValue: 100, minimumOrderValue: 199900 },
      { code: "OFF", discountType: "fixed", discountValue: 100, isActive: false },
    ]);
    const { token } = await shopper([[tan, 1]]);

    const messages = {};
    for (const code of ["OLD", "SOON", "GONE", "BIG", "OFF", "NOPE"]) {
      const res = await quote(token, code);
      expect(res.status).toBe(400);
      messages[code] = res.body.message;
    }

    expect(messages).toEqual({
      OLD: "This coupon has expired",
      SOON: "This coupon is not active yet",
      GONE: "This coupon has reached its usage limit",
      BIG: "Add items worth ₹1,000 more to use this coupon",
      OFF: "This coupon code is not valid",
      NOPE: "This coupon code is not valid",
    });
  });

  it("enforces the per-customer limit after an order uses the coupon", async () => {
    const { tan } = await seedShop();
    await coupon({ perUserLimit: 1 });
    const buyer = await shopper([[tan, 1]]);

    expect((await buyer.placeOrder({ couponCode: "SAVE10" })).status).toBe(201);
    expect((await Coupon.findOne({ code: "SAVE10" })).usedCount).toBe(1);

    await api().post("/api/cart/items").set(bearer(buyer.token)).send({ variantId: tan._id });
    const again = await quote(buyer.token, "SAVE10");
    expect(again.status).toBe(400);
    expect(again.body.message).toBe("You have already used this coupon");
  });
});

describe("coupon management", () => {
  it("lets admins create and edit coupons, and nobody else", async () => {
    const { token } = await admin();
    const customer = await createUser();
    const body = { code: "diwali25", discountType: "percentage", discountValue: 25, maximumDiscount: 50000 };

    const created = await api().post("/api/coupons").set(bearer(token)).send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.code).toBe("DIWALI25");

    expect((await api().post("/api/coupons").set(bearer(token)).send(body)).status).toBe(409);
    expect((await api().post("/api/coupons").set(bearer(customer.token)).send(body)).status).toBe(403);
    expect(
      (await api().post("/api/coupons").set(bearer(token)).send({ ...body, code: "HUGE", discountValue: 150 })).status
    ).toBe(400);

    const updated = await api()
      .put(`/api/coupons/${created.body.data._id}`)
      .set(bearer(token))
      .send({ usageLimit: 100, usedCount: 99 }); // usedCount is server-owned and ignored
    expect(updated.body.data).toMatchObject({ usageLimit: 100, usedCount: 0 });

    const list = await api().get("/api/coupons?search=diwali").set(bearer(token));
    expect(list.body.meta.total).toBe(1);
  });
});

describe("placing an order", () => {
  it("places a COD order: snapshot, totals, stock, ledger, sold count, empty cart", async () => {
    const { product, tan, black } = await seedShop();
    const { user, token, placeOrder } = await shopper([[tan, 2]]); // ₹1,998 → shipping ₹99

    const res = await placeOrder({ notes: "Ring the bell" });

    expect(res.status).toBe(201);
    const order = res.body.data;
    expect(order.orderNumber).toMatch(/^WS-\d{6}-0001$/);
    expect(order).toMatchObject({
      orderStatus: "pending",
      paymentStatus: "pending",
      paymentMethod: "cod",
      subtotal: 199800,
      discount: 0,
      shippingFee: storeDefaults.shippingFee,
      total: 199800 + storeDefaults.shippingFee,
      notes: "Ring the bell",
      shippingAddress: { fullName: "Asha Rao", postalCode: "560001" },
      payment: { method: "cod", status: "pending", amount: 199800 + storeDefaults.shippingFee },
      actions: { canCancel: true, canPay: false },
    });
    expect(order.items[0]).toMatchObject({
      productName: "Classic Tan",
      sku: "CT-TAN",
      variantName: "20mm",
      quantity: 2,
      unitPrice: 99900,
      lineTotal: 199800,
      attributes: { lugWidth: "20mm", strapLength: "120/75 mm" },
    });
    expect(order.statusHistory).toHaveLength(1);
    expect(order.idempotencyKey).toBeUndefined();

    expect(await stockOf(tan)).toBe(3);
    expect(await stockOf(black)).toBe(20);
    const ledger = await InventoryTransaction.find({ variantId: tan._id }).lean();
    expect(ledger).toMatchObject([{ type: "sale", quantity: -2, previousStock: 5, newStock: 3 }]);
    expect(String(ledger[0].referenceId)).toBe(order._id);
    expect((await Product.findById(product._id)).soldCount).toBe(2);
    expect((await Cart.findOne({ userId: user._id })).items).toHaveLength(0);

    const cart = await api().get("/api/cart").set(bearer(token));
    expect(cart.body.data.items).toEqual([]);
  });

  it("charges exactly what the checkout quote showed", async () => {
    const { tan, black } = await seedShop();
    await coupon();
    const { token, placeOrder } = await shopper([[tan, 1], [black, 1]]);

    const quote = await api().post("/api/orders/quote").set(bearer(token)).send({ couponCode: "SAVE10" });
    const res = await placeOrder({ couponCode: "SAVE10" });

    const { summary } = quote.body.data;
    expect(res.body.data).toMatchObject({
      subtotal: summary.subtotal,
      discount: summary.discount,
      shippingFee: summary.shipping,
      total: summary.total,
      couponCode: "SAVE10",
    });
    expect(summary.discount).toBe(24900); // 10% of ₹2,498 = ₹249.80, rounded down to whole rupees
  });

  it("refuses an order whose cart no longer matches stock, changing nothing", async () => {
    const { tan } = await seedShop();
    const { placeOrder } = await shopper([[tan, 4]]);
    await ProductVariant.updateOne({ _id: tan._id }, { stock: 3 });

    const res = await placeOrder();

    expect(res.status).toBe(409);
    expect(await stockOf(tan)).toBe(3);
    expect(await Order.countDocuments()).toBe(0);
    expect(await InventoryTransaction.countDocuments()).toBe(0);
  });

  it("sells the last units to only one of two simultaneous buyers", async () => {
    const { tan } = await seedShop();
    const first = await shopper([[tan, 3]]);
    const second = await shopper([[tan, 3]]);

    const results = await Promise.all([first.placeOrder(), second.placeOrder()]);

    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await stockOf(tan)).toBe(2);
    expect(await Order.countDocuments()).toBe(1);
  });

  it("returns the same order when a checkout is retried with the same Idempotency-Key", async () => {
    const { tan } = await seedShop();
    const { placeOrder } = await shopper([[tan, 1]]);

    const first = await placeOrder({}, "checkout-abc-12345");
    const retry = await placeOrder({}, "checkout-abc-12345");

    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(retry.body.data._id).toBe(first.body.data._id);
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf(tan)).toBe(4);
  });

  it("creates one order when the same checkout is sent twice at once", async () => {
    const { tan } = await seedShop();
    const { placeOrder } = await shopper([[tan, 1]]);

    const results = await Promise.all([placeOrder({}, "double-click-0001"), placeOrder({}, "double-click-0001")]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 201]);
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf(tan)).toBe(4);
  });

  it("keeps the order snapshot when the product changes later", async () => {
    const { product, tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const placed = await placeOrder();

    await Product.updateOne({ _id: product._id }, { name: "Renamed Strap" });
    await ProductVariant.updateOne({ _id: tan._id }, { price: 1 });

    const res = await api().get(`/api/orders/${placed.body.data._id}`).set(bearer(token));
    expect(res.body.data.items[0]).toMatchObject({ productName: "Classic Tan", unitPrice: 99900 });
    expect(res.body.data.total).toBe(placed.body.data.total);
  });

  it("rejects an empty cart, a foreign address and a bad payment method", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const other = await shopper();

    expect((await other.placeOrder()).status).toBe(400); // empty cart
    expect((await buyer.placeOrder({ addressId: other.address._id })).status).toBe(404);
    expect((await buyer.placeOrder({ paymentMethod: "card" })).status).toBe(400);
    expect((await api().post("/api/orders").send({})).status).toBe(401);
  });
});

describe("order lifecycle", () => {
  it("takes a COD order from placed to delivered, marking it paid on delivery", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const { setStatus } = await admin();
    const { _id } = (await placeOrder()).body.data;

    for (const status of ["confirmed", "processing", "shipped"]) {
      expect((await setStatus(_id, status)).status).toBe(200);
    }
    const delivered = await setStatus(_id, "delivered", "Left with the security desk");

    expect(delivered.body.data).toMatchObject({
      orderStatus: "delivered",
      paymentStatus: "paid",
      payment: { status: "paid" },
    });
    expect(delivered.body.data.statusHistory.map((event) => event.status)).toEqual([
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered",
    ]);

    const customerView = await api().get(`/api/orders/${_id}`).set(bearer(token));
    expect(customerView.body.data.actions.canCancel).toBe(false);
  });

  it("refuses skipped or backward steps, and customers changing status", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const { setStatus } = await admin();
    const { _id } = (await placeOrder()).body.data;

    const skipped = await setStatus(_id, "shipped");
    expect(skipped.status).toBe(400);
    expect(skipped.body.message).toBe("An order that is pending cannot be shipped");

    await setStatus(_id, "confirmed");
    expect((await setStatus(_id, "pending")).status).toBe(400);

    const byCustomer = await api().patch(`/api/orders/${_id}/status`).set(bearer(token)).send({ status: "cancelled" });
    expect(byCustomer.status).toBe(403);
  });

  it("lets the customer cancel before processing: stock and coupon come back", async () => {
    const { tan } = await seedShop();
    await coupon();
    const { token, placeOrder } = await shopper([[tan, 2]]);
    const { _id } = (await placeOrder({ couponCode: "SAVE10" })).body.data;
    expect(await stockOf(tan)).toBe(3);

    const res = await api().patch(`/api/orders/${_id}/cancel`).set(bearer(token)).send({ reason: "Ordered the wrong size" });

    expect(res.status).toBe(200);
    expect(res.body.data.orderStatus).toBe("cancelled");
    expect(res.body.data.statusHistory.at(-1).note).toBe("Cancelled by customer: Ordered the wrong size");
    expect(await stockOf(tan)).toBe(5);
    expect(await InventoryTransaction.countDocuments({ type: "cancellation", quantity: 2 })).toBe(1);
    expect((await Coupon.findOne({ code: "SAVE10" })).usedCount).toBe(0);

    expect((await api().patch(`/api/orders/${_id}/cancel`).set(bearer(token))).status).toBe(400);
  });

  it("stops the customer cancelling once the order is processing", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const { setStatus } = await admin();
    const { _id } = (await placeOrder()).body.data;
    await setStatus(_id, "confirmed");
    await setStatus(_id, "processing");

    const res = await api().patch(`/api/orders/${_id}/cancel`).set(bearer(token));

    expect(res.status).toBe(400);
    expect(await stockOf(tan)).toBe(4);
  });

  it("restocks and refunds a returned order", async () => {
    const { product, tan } = await seedShop();
    const { placeOrder } = await shopper([[tan, 1]]);
    const { setStatus } = await admin();
    const { _id } = (await placeOrder()).body.data;
    for (const status of ["confirmed", "processing", "shipped", "delivered"]) await setStatus(_id, status);

    const res = await setStatus(_id, "returned", "Strap too short");

    expect(res.body.data).toMatchObject({ orderStatus: "returned", paymentStatus: "refunded", payment: { status: "refunded" } });
    expect(await stockOf(tan)).toBe(5);
    expect((await Product.findById(product._id)).soldCount).toBe(0);
    expect((await setStatus(_id, "delivered")).status).toBe(400); // terminal
  });

  it("shows customers only their own orders; admins see and filter all", async () => {
    const { tan } = await seedShop();
    const a = await shopper([[tan, 1]]);
    const b = await shopper([[tan, 1]]);
    const { token: adminToken, setStatus } = await admin();
    const orderA = (await a.placeOrder()).body.data;
    await b.placeOrder();
    await setStatus(orderA._id, "confirmed");

    const listA = await api().get("/api/orders").set(bearer(a.token));
    expect(listA.body.data.map((order) => order._id)).toEqual([orderA._id]);
    expect(listA.body.data[0]).toMatchObject({ itemCount: 1, preview: [{ productName: "Classic Tan" }] });
    expect((await api().get(`/api/orders/${orderA._id}`).set(bearer(b.token))).status).toBe(404);

    const all = await api().get("/api/orders").set(bearer(adminToken));
    expect(all.body.meta.total).toBe(2);
    expect(all.body.data[0].customer.email).toMatch(/@example\.com$/);

    const confirmed = await api().get("/api/orders?status=confirmed").set(bearer(adminToken));
    expect(confirmed.body.data.map((order) => order._id)).toEqual([orderA._id]);

    const byNumber = await api().get(`/api/orders?search=${orderA.orderNumber.slice(-4)}`).set(bearer(adminToken));
    expect(byNumber.body.data.map((order) => order._id)).toContain(orderA._id);
  });
});

describe("mock online payment", () => {
  const pay = async (token, orderId, outcome) => {
    const started = await api().post("/api/payments/create").set(bearer(token)).send({ orderId });
    const { paymentId, providerOrderId } = started.body.data;
    const verified = await api()
      .post("/api/payments/verify")
      .set(bearer(token))
      .send({ paymentId, providerOrderId, outcome });
    return { started, verified, paymentId, providerOrderId };
  };

  it("confirms the order when the payment succeeds; verifying again changes nothing", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const order = (await placeOrder({ paymentMethod: "mock" })).body.data;
    expect(order.actions.canPay).toBe(true);

    const { started, verified, paymentId, providerOrderId } = await pay(token, order._id, "success");

    expect(started.status).toBe(201);
    expect(started.body.data).toMatchObject({ amount: order.total, currency: "INR", provider: "mockpay" });
    expect(verified.status).toBe(200);
    expect(verified.body.data.payment).toMatchObject({ status: "paid" });
    expect(verified.body.data.payment.transactionId).toMatch(/^mockpay_txn_/);
    expect(verified.body.data.order).toMatchObject({ orderStatus: "confirmed", paymentStatus: "paid" });

    const again = await api()
      .post("/api/payments/verify")
      .set(bearer(token))
      .send({ paymentId, providerOrderId, outcome: "failure" });
    expect(again.body.data.payment.status).toBe("paid");

    const detail = await api().get(`/api/orders/${order._id}`).set(bearer(token));
    expect(detail.body.data.statusHistory.map((event) => event.status)).toEqual(["pending", "confirmed"]);
  });

  it("keeps the order pending after a failed payment and allows another attempt", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const order = (await placeOrder({ paymentMethod: "mock" })).body.data;

    const failed = await pay(token, order._id, "failure");
    expect(failed.verified.body.data.payment.status).toBe("failed");
    expect(failed.verified.body.data.order).toMatchObject({ orderStatus: "pending", paymentStatus: "failed" });

    // The old attempt is over.
    const stale = await api()
      .post("/api/payments/verify")
      .set(bearer(token))
      .send({ paymentId: failed.paymentId, providerOrderId: failed.providerOrderId, outcome: "success" });
    expect(stale.status).toBe(400);

    const retry = await pay(token, order._id, "success");
    expect(retry.started.body.data.providerOrderId).not.toBe(failed.providerOrderId);
    expect(retry.verified.body.data.order.orderStatus).toBe("confirmed");
  });

  it("does not let an admin confirm an unpaid online order, and refunds a cancelled paid one", async () => {
    const { tan } = await seedShop();
    const { token, placeOrder } = await shopper([[tan, 1]]);
    const { setStatus } = await admin();
    const order = (await placeOrder({ paymentMethod: "mock" })).body.data;

    expect((await setStatus(order._id, "confirmed")).status).toBe(400);

    await pay(token, order._id, "success");
    const cancelled = await api().patch(`/api/orders/${order._id}/cancel`).set(bearer(token));

    expect(cancelled.body.data).toMatchObject({ orderStatus: "cancelled", paymentStatus: "refunded" });
    expect(cancelled.body.data.payment.status).toBe("refunded");
  });

  it("refuses to open an online payment for a COD order or someone else's order", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const other = await createUser();
    const order = (await buyer.placeOrder()).body.data;

    const cod = await api().post("/api/payments/create").set(bearer(buyer.token)).send({ orderId: order._id });
    expect(cod.status).toBe(400);

    const foreign = await api().post("/api/payments/create").set(bearer(other.token)).send({ orderId: order._id });
    expect(foreign.status).toBe(404);
  });
});

describe("inventory", () => {
  it("adjusts stock with a reason and keeps a ledger", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    const adjust = (body) => api().post("/api/inventory/adjust").set(bearer(token)).send(body);

    expect((await adjust({ variantId: tan._id, change: 10, type: "restock", reason: "Supplier delivery" })).status).toBe(201);
    expect((await adjust({ variantId: tan._id, change: -2, reason: "Damaged in storage" })).status).toBe(201);
    expect(await stockOf(tan)).toBe(13);

    const below = await adjust({ variantId: tan._id, change: -50, reason: "Count correction" });
    expect(below.status).toBe(400);
    expect((await adjust({ variantId: tan._id, change: 5 })).status).toBe(400); // no reason
    expect(await stockOf(tan)).toBe(13);

    const history = await api().get(`/api/inventory/${tan._id}/history`).set(bearer(token));
    expect(history.body.data.map((row) => [row.type, row.quantity, row.newStock])).toEqual([
      ["adjustment", -2, 13],
      ["restock", 10, 15],
    ]);
    expect(history.body.data[0].performedBy.email).toMatch(/@example\.com$/);
  });

  it("records a new variant's opening stock in the ledger", async () => {
    const { product, tan } = await seedShop();
    const { token } = await admin();

    const res = await api()
      .post("/api/product-variants")
      .set(bearer(token))
      .send({ productId: product._id, sku: "CT-NEW", price: 129900, lugWidthId: tan.lugWidthId, stock: 8 });

    expect(res.status).toBe(201);
    expect(res.body.data.stock).toBe(8);
    const rows = await InventoryTransaction.find({ variantId: res.body.data._id }).lean();
    expect(rows).toMatchObject([{ type: "restock", quantity: 8, previousStock: 0, newStock: 8, reason: "Opening stock" }]);
    expect(String(rows[0].performedBy)).toMatch(/^[a-f0-9]{24}$/);
  });

  it("records a stock figure set from the variant edit form in the ledger", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();

    const res = await api().put(`/api/product-variants/${tan._id}`).set(bearer(token)).send({ stock: 12, price: 89900 });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ stock: 12, price: 89900 });
    const [row] = await InventoryTransaction.find({ variantId: tan._id }).lean();
    expect(row).toMatchObject({ type: "adjustment", quantity: 7, previousStock: 5, newStock: 12 });
  });

  it("lists low-stock variants for admins only", async () => {
    const { tan, black } = await seedShop();
    const { token } = await admin();
    const customer = await createUser();
    await ProductVariant.updateOne({ _id: black._id }, { lowStockThreshold: 2 });

    const low = await api().get("/api/inventory?lowStock=true").set(bearer(token));
    expect(low.body.data.map((row) => row.sku)).toEqual(["CT-TAN"]);
    expect(low.body.data[0]).toMatchObject({ stock: 5, isLowStock: true, product: { name: "Classic Tan" } });

    const search = await api().get("/api/inventory?search=blk").set(bearer(token));
    expect(search.body.data.map((row) => row.variantId)).toEqual([String(black._id)]);

    expect((await api().get("/api/inventory").set(bearer(customer.token))).status).toBe(403);
    expect(await stockOf(tan)).toBe(5);
  });
});
