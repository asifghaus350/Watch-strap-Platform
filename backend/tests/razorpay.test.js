const { db, api, bearer } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const Order = require("../src/models/Order");
const Payment = require("../src/models/Payment");
const razorpay = require("../src/modules/payments/razorpay");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const KEY_SECRET = "test_secret_123";
const WEBHOOK_SECRET = "hook_secret_456";

beforeEach(() => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
});
afterEach(() => {
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  jest.restoreAllMocks();
});

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });

/**
 * A pretend Razorpay: orders get "order_1", "order_2"...; `payments` holds
 * what GET /payments/:id answers; `calls` records every request.
 */
const fakeRazorpay = ({ refundStatus = 200 } = {}) => {
  const state = { calls: [], payments: {}, orders: 0 };
  jest.spyOn(global, "fetch").mockImplementation(async (url, options = {}) => {
    const path = url.replace("https://api.razorpay.com/v1", "");
    const body = options.body ? JSON.parse(options.body) : null;
    state.calls.push({ method: options.method, path, body, auth: options.headers?.Authorization });
    if (path === "/orders") return json(200, { id: `order_${(state.orders += 1)}`, amount: body.amount });
    const capture = path.match(/^\/payments\/(.+)\/capture$/);
    if (capture) {
      state.payments[capture[1]].status = "captured";
      return json(200, state.payments[capture[1]]);
    }
    if (/\/refund$/.test(path)) return refundStatus === 200 ? json(200, { id: "rfnd_1" }) : json(refundStatus, { error: { description: "Refund refused" } });
    const payment = path.match(/^\/payments\/(.+)$/);
    if (payment) return json(200, state.payments[payment[1]]);
    return json(404, {});
  });
  return state;
};

const placeOnline = async () => {
  const { tan } = await seedShop();
  const buyer = await shopper([[tan, 1]]);
  const order = (await buyer.placeOrder({ paymentMethod: "mock" })).body.data;
  return { ...buyer, order };
};

const start = (token, orderId) => api().post("/api/payments/create").set(bearer(token)).send({ orderId });
const verify = (token, body) => api().post("/api/payments/verify").set(bearer(token)).send(body);
const sign = (orderId, paymentId) => razorpay.hmac(KEY_SECRET, `${orderId}|${paymentId}`);

describe("Razorpay (D42)", () => {
  it("opens a Razorpay order for the order total and tells the page how to open the checkout", async () => {
    const fake = fakeRazorpay();
    const { token, order } = await placeOnline();

    const started = await start(token, order._id);

    expect(started.status).toBe(201);
    expect(started.body.data).toMatchObject({
      provider: "razorpay",
      providerOrderId: "order_1",
      keyId: "rzp_test_key",
      amount: order.total,
      prefill: { name: "Asha Rao", contact: "9876543210" },
    });
    expect(fake.calls[0]).toMatchObject({ method: "POST", path: "/orders", body: { amount: order.total, currency: "INR", receipt: order.orderNumber } });
    expect(fake.calls[0].auth).toBe(`Basic ${Buffer.from("rzp_test_key:" + KEY_SECRET).toString("base64")}`);
    expect(started.body.data).not.toHaveProperty("keySecret");

    const settings = await api().get("/api/settings");
    expect(settings.body.data.features.onlinePayment).toBe("razorpay");
  });

  it("confirms the order only with a valid signature and a matching payment, capturing it if needed", async () => {
    const fake = fakeRazorpay();
    const { token, order } = await placeOnline();
    const { paymentId, providerOrderId } = (await start(token, order._id)).body.data;
    fake.payments.pay_1 = { id: "pay_1", order_id: providerOrderId, amount: order.total, status: "authorized" };

    const forged = await verify(token, { paymentId, providerOrderId, outcome: "success", gatewayPaymentId: "pay_1", signature: "0".repeat(64) });
    expect(forged.status).toBe(400);
    expect((await Order.findById(order._id)).orderStatus).toBe("pending");

    const paid = await verify(token, { paymentId, providerOrderId, outcome: "success", gatewayPaymentId: "pay_1", signature: sign(providerOrderId, "pay_1") });
    expect(paid.status).toBe(200);
    expect(paid.body.data.order).toMatchObject({ orderStatus: "confirmed", paymentStatus: "paid" });
    expect(paid.body.data.payment).toMatchObject({ status: "paid", transactionId: "pay_1", provider: "razorpay" });
    expect(fake.calls.some((call) => call.path === "/payments/pay_1/capture")).toBe(true);
  });

  it("refuses a payment of another amount", async () => {
    const fake = fakeRazorpay();
    const { token, order } = await placeOnline();
    const { paymentId, providerOrderId } = (await start(token, order._id)).body.data;
    fake.payments.pay_2 = { id: "pay_2", order_id: providerOrderId, amount: 100, status: "captured" };

    const result = await verify(token, { paymentId, providerOrderId, outcome: "success", gatewayPaymentId: "pay_2", signature: sign(providerOrderId, "pay_2") });

    expect(result.status).toBe(400);
    expect((await Order.findById(order._id)).paymentStatus).not.toBe("paid");
  });

  it("does not accept a simulated payment once Razorpay is on", async () => {
    const { token, order } = await placeOnline();
    delete process.env.RAZORPAY_KEY_ID;
    const { paymentId, providerOrderId } = (await start(token, order._id)).body.data; // a mockpay attempt
    process.env.RAZORPAY_KEY_ID = "rzp_test_key";

    const result = await verify(token, { paymentId, providerOrderId, outcome: "success" });

    expect(result.status).toBe(400);
    expect((await Order.findById(order._id)).orderStatus).toBe("pending");
  });

  it("confirms a payment from the signed webhook (tab closed), once", async () => {
    fakeRazorpay();
    const { token, order } = await placeOnline();
    const { providerOrderId } = (await start(token, order._id)).body.data;
    const event = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_9", order_id: providerOrderId, amount: order.total, status: "captured" } } },
    });
    const send = (signature) =>
      api().post("/api/payments/razorpay-webhook").set("Content-Type", "application/json").set("X-Razorpay-Signature", signature).send(event);

    expect((await send("bad")).status).toBe(400);
    expect((await Order.findById(order._id)).orderStatus).toBe("pending");

    const signature = razorpay.hmac(WEBHOOK_SECRET, event);
    expect((await send(signature)).body.data).toEqual({ handled: true });
    expect(await Order.findById(order._id).lean()).toMatchObject({ orderStatus: "confirmed", paymentStatus: "paid" });
    expect((await send(signature)).body.data).toEqual({ handled: false });
  });

  it("refunds through Razorpay when a paid order is cancelled; a refused refund leaves the order as it was", async () => {
    const fake = fakeRazorpay({ refundStatus: 500 });
    const { token, order } = await placeOnline();
    const { paymentId, providerOrderId } = (await start(token, order._id)).body.data;
    fake.payments.pay_3 = { id: "pay_3", order_id: providerOrderId, amount: order.total, status: "captured" };
    await verify(token, { paymentId, providerOrderId, outcome: "success", gatewayPaymentId: "pay_3", signature: sign(providerOrderId, "pay_3") });

    const refused = await api().patch(`/api/orders/${order._id}/cancel`).set(bearer(token));
    expect(refused.status).toBe(502);
    expect(await Order.findById(order._id).lean()).toMatchObject({ orderStatus: "confirmed", paymentStatus: "paid" });

    fakeRazorpay();
    const cancelled = await api().patch(`/api/orders/${order._id}/cancel`).set(bearer(token));
    expect(cancelled.body.data).toMatchObject({ orderStatus: "cancelled", paymentStatus: "refunded" });
    expect(await Payment.findOne({ orderId: order._id }).lean()).toMatchObject({ status: "refunded", refundId: "rfnd_1" });
    const refundCall = global.fetch.mock.calls.find(([url]) => url.endsWith("/payments/pay_3/refund"));
    expect(JSON.parse(refundCall[1].body).amount).toBe(order.total);
  });

  it("has no online payment in production without keys", () => {
    delete process.env.RAZORPAY_KEY_ID;
    const before = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      expect(razorpay.onlineMode()).toBeNull();
      process.env.RAZORPAY_KEY_ID = "rzp_live_key";
      expect(razorpay.onlineMode()).toBe("razorpay");
    } finally {
      process.env.NODE_ENV = before;
    }
    delete process.env.RAZORPAY_KEY_ID;
    expect(razorpay.onlineMode()).toBe("demo");
  });
});
