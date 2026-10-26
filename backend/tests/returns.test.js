const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin, stockOf } = require("./shopFixtures");
const Order = require("../src/models/Order");
const Payment = require("../src/models/Payment");
const Product = require("../src/models/Product");
const ReturnRequest = require("../src/models/ReturnRequest");
const ActivityLog = require("../src/models/ActivityLog");
const { outbox: emails } = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { settleStaffAlerts } = require("../src/modules/notifications/staffAlerts.service");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);
beforeEach(() => {
  emails.length = 0;
});
afterEach(() => {
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  jest.restoreAllMocks();
});

const settle = async () => {
  await settleOrderUpdates();
  await settleStaffAlerts();
};

const DELIVER = ["confirmed", "processing", "shipped", "delivered"];

/** A customer with a delivered COD order: 2 × tan (₹999) and 1 × black (₹1,499). */
const deliveredOrder = async () => {
  const shop = await seedShop();
  const buyer = await shopper([
    [shop.tan, 2],
    [shop.black, 1],
  ]);
  const order = (await buyer.placeOrder()).body.data;
  const staff = await admin();
  for (const status of DELIVER) await staff.setStatus(order._id, status);
  await settle();
  emails.length = 0;
  return { ...shop, buyer, staff, order };
};

const ask = (buyer, orderId, body) => api().post(`/api/orders/${orderId}/returns`).set(bearer(buyer.token)).send(body);
const staffCall = (token, method, path, body) => api()[method](`/api/returns${path}`).set(bearer(token)).send(body);

describe("return requests: the customer", () => {
  it("lists what can still go back and refuses a request before delivery", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    expect(order.actions.canRequestReturn).toBe(false);
    const early = await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "changed_mind" });
    expect(early.status).toBe(400);
    expect(early.body.message).toBe("A return can be asked for once the order is delivered");
  });

  it("asks for some units back, tells the customer and the team, and allows one open request per order", async () => {
    const { buyer, order } = await deliveredOrder();
    const detail = (await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data;
    expect(detail.actions.canRequestReturn).toBe(true);
    expect(detail.returnable.map((line) => [line.sku, line.left, line.open])).toEqual([
      ["CT-TAN", 2, true],
      ["CT-BLK", 1, true],
    ]);

    const tooMany = await ask(buyer, order._id, { items: [{ index: 0, quantity: 3 }], reason: "does_not_fit" });
    expect(tooMany.body.message).toBe("Classic Tan: you can return up to 2");
    expect((await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "bored" })).status).toBe(400);

    const sent = await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "does_not_fit", details: "Too short for my wrist" });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({ status: "requested", reason: "does_not_fit", items: [{ sku: "CT-TAN", quantity: 1 }] });
    expect(sent.body.data.returnNumber).toMatch(/^RR-\d{6}-0001$/);

    await settle();
    const toCustomer = emails.find((email) => email.to === buyer.user.email);
    expect(toCustomer.subject).toBe(`We have your return request ${sent.body.data.returnNumber} · Watch Strap Co.`);
    const toTeam = emails.find((email) => email.to === "support@watchstrap.local");
    expect(toTeam.subject).toContain(`Return request ${sent.body.data.returnNumber}`);
    expect(toTeam.text).toContain("Reason: Does not fit my watch.");

    const second = await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "changed_mind" });
    expect(second.status).toBe(409);
    const again = (await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data;
    expect(again.actions.canRequestReturn).toBe(false);
    expect(again.returns).toHaveLength(1);
    expect(again.returns[0]).not.toHaveProperty("userId");

    // Withdrawn while undecided, a new request can be sent.
    const withdrawn = await api().patch(`/api/orders/${order._id}/returns/${sent.body.data._id}/cancel`).set(bearer(buyer.token));
    expect(withdrawn.body.data.status).toBe("cancelled");
    expect((await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "changed_mind" })).status).toBe(201);

    // Someone else's order is not found.
    const stranger = await createUser();
    expect((await ask(stranger, order._id, { items: [{ index: 0, quantity: 1 }], reason: "changed_mind" })).status).toBe(404);
  });

  it("closes the window after the return days and takes a vintage piece back only when it is not as promised", async () => {
    const { buyer, order } = await deliveredOrder();
    await Order.updateOne({ _id: order._id }, { $set: { "items.1.kind": "watch", "items.1.condition": "vintage" } });

    const vintage = await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "changed_mind" });
    expect(vintage.status).toBe(400);
    expect(vintage.body.message).toContain("is a vintage piece");

    // Delivered 3 days ago: the vintage window (48 hours) is closed, the strap one (7 days) is open.
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await Order.updateOne({ _id: order._id, "statusHistory.status": "delivered" }, { $set: { "statusHistory.$.at": threeDaysAgo } });
    const closed = await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "not_as_described" });
    expect(closed.body.message).toBe("The return window for Classic Tan has closed");
    expect((await ask(buyer, order._id, { items: [{ index: 0, quantity: 2 }], reason: "damaged" })).status).toBe(201);
  });
});

describe("return requests: the team", () => {
  it("approves, then completes a partial return: stock back, a share refunded, reports net of it", async () => {
    const { buyer, staff, order, tan } = await deliveredOrder();
    const request = (await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "does_not_fit" })).body.data;

    const list = await staffCall(staff.token, "get", "?status=requested");
    expect(list.body.data.map((row) => row.returnNumber)).toEqual([request.returnNumber]);
    expect(list.body.meta.statusCounts).toMatchObject({ requested: 1, approved: 0 });
    expect((await api().get("/api/admin/dashboard").set(bearer(staff.token))).body.data.needsAction).toMatchObject({ returnsToDecide: 1 });

    // Not completed before it is approved.
    expect((await staffCall(staff.token, "patch", `/${request._id}/complete`, {})).status).toBe(400);
    const approved = await staffCall(staff.token, "patch", `/${request._id}/approve`, { message: "Our courier picks it up on Monday." });
    expect(approved.body.data.status).toBe("approved");
    expect(emails.find((email) => email.subject.startsWith(`Your return ${request.returnNumber} is approved`)).text).toContain("Our courier picks it up on Monday.");
    // The customer can no longer withdraw it.
    expect((await api().patch(`/api/orders/${order._id}/returns/${request._id}/cancel`).set(bearer(buyer.token))).status).toBe(400);

    const detail = (await staffCall(staff.token, "get", `/${request._id}`)).body.data;
    const share = Math.round(((order.total - order.shippingFee) * 99900) / (2 * 99900 + 149900) / 100) * 100;
    expect(detail.completion).toMatchObject({ wholeOrder: false, refund: share, maxRefund: order.total });
    expect(detail.customer.email).toBe(buyer.user.email);

    expect((await staffCall(staff.token, "patch", `/${request._id}/complete`, { refundAmount: order.total + 1 })).status).toBe(400);
    const stockBefore = await stockOf(tan);
    const done = await staffCall(staff.token, "patch", `/${request._id}/complete`, { note: "Refunded by UPI" });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ status: "completed", refundAmount: share, wholeOrder: false });

    expect(await stockOf(tan)).toBe(stockBefore + 1);
    const saved = await Order.findById(order._id).lean();
    expect(saved).toMatchObject({ orderStatus: "delivered", refundedAmount: share });
    expect(saved.items.map((item) => item.returnedQuantity)).toEqual([1, 0]);
    expect((await Product.findById(saved.items[0].productId).lean()).soldCount).toBe(2); // 3 sold, 1 back
    expect(emails.find((email) => email.subject.startsWith(`Your return ${request.returnNumber} is complete`)).text).toContain("being sent by our team");

    const report = (await api().get("/api/admin/reports/sales").set(bearer(staff.token))).body.data.summary;
    expect(report).toMatchObject({ revenue: order.total - share, units: 2, refunded: share });
    const customers = (await api().get("/api/users").set(bearer(staff.token))).body.data;
    expect(customers.find((user) => user._id === String(buyer.user._id)).totalSpent).toBe(order.total - share);

    // The rest can still be asked back.
    const after = (await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data;
    expect(after.returnable.map((line) => [line.sku, line.left])).toEqual([
      ["CT-TAN", 1],
      ["CT-BLK", 1],
    ]);

    await new Promise((resolve) => setTimeout(resolve, 50));
    const logged = await ActivityLog.find({ entityType: "returnRequest" }).sort({ createdAt: 1 }).lean();
    expect(logged.map((entry) => entry.summary)).toEqual([`Approved return ${request.returnNumber}`, expect.stringContaining(`Completed return ${request.returnNumber}`)]);
  });

  it("returns the whole order when every unit comes back, and a later 'returned' does not count stock twice", async () => {
    const { buyer, staff, order, tan, black } = await deliveredOrder();
    const [tanStock, blackStock] = [await stockOf(tan), await stockOf(black)];
    const request = (await ask(buyer, order._id, { items: [{ index: 0, quantity: 2 }, { index: 1, quantity: 1 }], reason: "changed_mind" })).body.data;
    await staffCall(staff.token, "patch", `/${request._id}/approve`, {});
    expect((await staffCall(staff.token, "get", `/${request._id}`)).body.data.completion).toMatchObject({ wholeOrder: true, refund: order.total });

    const done = await staffCall(staff.token, "patch", `/${request._id}/complete`, {});
    expect(done.body.data).toMatchObject({ status: "completed", wholeOrder: true, refundAmount: order.total });
    expect(await Order.findById(order._id).lean()).toMatchObject({ orderStatus: "returned", paymentStatus: "refunded" });
    expect([await stockOf(tan), await stockOf(black)]).toEqual([tanStock + 2, blackStock + 1]);
    await settle();
    expect(emails.some((email) => email.subject.startsWith(`We received the return of order ${order.orderNumber}`))).toBe(true);
  });

  it("marks the order returned after a partial return without restocking those units again", async () => {
    const { buyer, staff, order, tan, black } = await deliveredOrder();
    const request = (await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "damaged" })).body.data;
    await staffCall(staff.token, "patch", `/${request._id}/approve`, {});
    await staffCall(staff.token, "patch", `/${request._id}/complete`, {});
    const [tanStock, blackStock] = [await stockOf(tan), await stockOf(black)];

    // A second request is open when the whole parcel comes back and staff mark the order returned.
    const second = (await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "damaged" })).body.data;
    expect((await staff.setStatus(order._id, "returned")).status).toBe(200);
    expect([await stockOf(tan), await stockOf(black)]).toEqual([tanStock + 1, blackStock + 1]);
    expect(await ReturnRequest.findById(second._id).lean()).toMatchObject({ status: "completed", wholeOrder: true });
  });

  it("refunds a partial return through Razorpay for a Razorpay payment", async () => {
    const { buyer, staff, order } = await deliveredOrder();
    process.env.RAZORPAY_KEY_ID = "rzp_test_key";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    await Payment.updateOne({ orderId: order._id }, { $set: { provider: "razorpay", transactionId: "pay_9", status: "paid" } });
    const refunds = [];
    jest.spyOn(global, "fetch").mockImplementation(async (url, options) => {
      refunds.push({ url, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ id: "rfnd_7" }) };
    });

    const request = (await ask(buyer, order._id, { items: [{ index: 1, quantity: 1 }], reason: "damaged" })).body.data;
    await staffCall(staff.token, "patch", `/${request._id}/approve`, {});
    const done = await staffCall(staff.token, "patch", `/${request._id}/complete`, { refundAmount: 149900 });
    expect(done.body.data.refundAmount).toBe(149900);
    expect(refunds).toEqual([{ url: "https://api.razorpay.com/v1/payments/pay_9/refund", body: { amount: 149900, notes: { reason: `Return ${request.returnNumber}` } } }]);
    expect((await ReturnRequest.findById(request._id).lean()).refundId).toBe("rfnd_7");
    expect(emails.find((email) => email.subject.startsWith(`Your return ${request.returnNumber} is complete`)).text).toContain("original payment method");
  });

  it("needs a reason to reject, and lets support decide but not complete", async () => {
    const { buyer, order } = await deliveredOrder();
    const request = (await ask(buyer, order._id, { items: [{ index: 0, quantity: 1 }], reason: "changed_mind" })).body.data;
    const { token: support } = await createUser({ role: "support" });

    expect((await staffCall(support, "patch", `/${request._id}/reject`, {})).status).toBe(400);
    expect((await staffCall(support, "patch", `/${request._id}/approve`, {})).status).toBe(200);
    expect((await staffCall(support, "patch", `/${request._id}/complete`, {})).status).toBe(403);
    const rejected = await staffCall(support, "patch", `/${request._id}/reject`, { message: "The strap has been worn and cut to size." });
    expect(rejected.body.data).toMatchObject({ status: "rejected", staffMessage: "The strap has been worn and cut to size." });
    expect(emails.find((email) => email.subject.startsWith(`About your return request ${request.returnNumber}`)).text).toContain("cut to size");
    expect((await staffCall(buyer.token, "get", "")).status).toBe(403);
  });
});
