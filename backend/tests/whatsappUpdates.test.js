const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Notification = require("../src/models/Notification");
const User = require("../src/models/User");
const { outbox } = require("../src/modules/notifications/whatsapp");
const { settleOrderUpdates, notifyOrder } = require("../src/modules/notifications/orderUpdates.service");

// The PIN in the fixtures (560001, Bengaluru) arrives in 2 to 3 working days.
const WINDOW = /^between \w{3}, \d{1,2} \w{3} and \w{3}, \d{1,2} \w{3}$/;

beforeAll(db.connect);
afterEach(async () => {
  await settleOrderUpdates();
  await db.clear();
});
afterAll(db.disconnect);

beforeEach(() => {
  outbox.length = 0;
});

/** A shopper with a strap in the cart who places a COD order. */
const placeCod = async (body = {}) => {
  const shop = await seedShop();
  const buyer = await shopper([[shop.tan, 1]]);
  const placed = await buyer.placeOrder({ whatsappUpdates: true, ...body });
  await settleOrderUpdates();
  return { shop, buyer, order: placed.body.data };
};

const moveTo = async (token, orderId, statuses) => {
  for (const [status, note] of statuses) {
    const res = await api().patch(`/api/orders/${orderId}/status`).set(bearer(token)).send({ status, note });
    expect(res.status).toBe(200);
  }
  await settleOrderUpdates();
};

describe("WhatsApp order updates (development: kept in the outbox)", () => {
  it("sends 'placed' to the delivery phone of a customer who asked, and remembers the choice", async () => {
    const { buyer, order } = await placeCod();

    expect(order.whatsapp).toMatchObject({ phone: "9876543210" });
    expect(outbox).toEqual([
      expect.objectContaining({
        to: "9876543210",
        template: "order_placed",
        params: ["Asha", order.orderNumber, "₹1,098", expect.stringMatching(WINDOW), `http://localhost:5173/account/orders/${order._id}`],
      }),
    ]);
    expect(outbox[0].text).toBe(
      `Hi Asha, thank you for your order ${order.orderNumber} of ₹1,098 from Watch Strap Co. Expected delivery: ${outbox[0].params[3]}. We will message you when it ships. Track it here: http://localhost:5173/account/orders/${order._id}`
    );
    expect((await User.findById(buyer.user._id).lean()).whatsappUpdates).toBe(true);

    const detail = await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token));
    expect(detail.body.data.whatsappUpdates).toEqual([expect.objectContaining({ event: "placed", status: "logged", to: "9876543210", attempts: 1 })]);
    expect(detail.body.data.whatsappUpdates[0].error).toBeUndefined();
  });

  it("sends nothing to a customer who did not ask", async () => {
    const { buyer, order } = await placeCod({ whatsappUpdates: false });
    expect(order.whatsapp.phone).toBeNull();
    expect(outbox).toEqual([]);
    expect((await User.findById(buyer.user._id).lean()).whatsappUpdates).toBe(false);
  });

  it("follows the order: shipped with the store's note, then delivered; no message for the steps in between", async () => {
    const { order } = await placeCod();
    const { token } = await admin();

    await moveTo(token, order._id, [["confirmed"], ["processing"], ["shipped", "Shipped with Delhivery, AWB 1234567890"], ["delivered"]]);

    expect(outbox.map((message) => message.template)).toEqual(["order_placed", "order_shipped", "order_delivered"]);
    expect(outbox[1].text).toMatch(/has shipped\. Shipped with Delhivery, AWB 1234567890 Expected delivery between \w{3}, \d{1,2} \w{3} and \w{3}, \d{1,2} \w{3}\. Track it here:/);
    expect(outbox[2].params).toEqual(["Asha", order.orderNumber, expect.stringContaining(`/account/orders/${order._id}`)]);
  });

  it("tells the customer about a cancellation", async () => {
    const { buyer, order } = await placeCod();
    await api().patch(`/api/orders/${order._id}/cancel`).set(bearer(buyer.token)).send({ reason: "Ordered the wrong size" });
    await settleOrderUpdates();

    expect(outbox.at(-1)).toMatchObject({ template: "order_cancelled", params: ["Asha", order.orderNumber, "No payment was taken.", expect.any(String)] });
  });

  it("says 'placed' for an online order only once it is paid, and only once", async () => {
    const shop = await seedShop();
    const buyer = await shopper([[shop.tan, 1]]);
    const order = (await buyer.placeOrder({ paymentMethod: "mock", whatsappUpdates: true })).body.data;
    await settleOrderUpdates();
    expect(outbox).toEqual([]);

    const started = await api().post("/api/payments/create").set(bearer(buyer.token)).send({ orderId: order._id });
    const { paymentId, providerOrderId } = started.body.data;
    for (let i = 0; i < 2; i += 1) {
      await api().post("/api/payments/verify").set(bearer(buyer.token)).send({ paymentId, providerOrderId, outcome: "success" });
    }
    await settleOrderUpdates();

    expect(outbox.map((message) => message.template)).toEqual(["order_placed"]);
  });

  it("sends each event once even when it is triggered twice at the same time", async () => {
    const { order } = await placeCod();
    notifyOrder(order._id, "placed");
    notifyOrder(order._id, "placed");
    await settleOrderUpdates();

    expect(await Notification.countDocuments({ orderId: order._id, channel: "whatsapp" })).toBe(1);
    expect(outbox).toHaveLength(1);
  });

  it("lets the customer turn updates off for an order, and nobody else", async () => {
    const { buyer, order } = await placeCod();
    const stranger = await shopper();
    expect((await api().patch(`/api/orders/${order._id}/whatsapp`).set(bearer(stranger.token)).send({ enabled: false })).status).toBe(404);

    const off = await api().patch(`/api/orders/${order._id}/whatsapp`).set(bearer(buyer.token)).send({ enabled: false });
    expect(off.body.message).toBe("WhatsApp updates turned off");
    expect(off.body.data.whatsapp.phone).toBeNull();

    const { token } = await admin();
    await moveTo(token, order._id, [["confirmed"], ["processing"], ["shipped"]]);
    expect(outbox.map((message) => message.template)).toEqual(["order_placed"]);

    const on = await api().patch(`/api/orders/${order._id}/whatsapp`).set(bearer(buyer.token)).send({ enabled: true });
    expect(on.body.data.whatsapp.phone).toBe("9876543210");
  });

  it("keeps the preference in the profile", async () => {
    const { token } = await shopper();
    const res = await api().put("/api/auth/profile").set(bearer(token)).send({ whatsappUpdates: true });
    expect(res.status).toBe(200);
    expect(res.body.data.user.whatsappUpdates).toBe(true);
  });

  it("tells the storefront that updates are available", async () => {
    const res = await api().get("/api/settings");
    expect(res.body.data.features).toEqual({ whatsappUpdates: true, courierBooking: false, onlinePayment: "demo" });
  });
});

describe("WhatsApp Cloud API", () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1098765";
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  const answer = (status, body) => jest.fn(async () => ({ ok: status < 300, status, json: async () => body }));

  it("sends the approved template to the customer's number", async () => {
    global.fetch = answer(200, { messages: [{ id: "wamid.ABC" }] });
    const { buyer, order } = await placeCod();

    const [url, request] = global.fetch.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v21.0/1098765/messages");
    expect(request.headers.Authorization).toBe("Bearer test-token");
    expect(JSON.parse(request.body)).toEqual({
      messaging_product: "whatsapp",
      to: "919876543210",
      type: "template",
      template: {
        name: "order_placed",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: ["Asha", order.orderNumber, "₹1,098", expect.stringMatching(WINDOW), expect.stringContaining("/account/orders/")].map((text) => ({ type: "text", text })),
          },
        ],
      },
    });
    expect(outbox).toEqual([]);

    const detail = await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token));
    expect(detail.body.data.whatsappUpdates[0]).toMatchObject({ status: "sent", sentAt: expect.any(String) });
  });

  it("records a refused message, and an admin can send it again", async () => {
    global.fetch = answer(400, { error: { message: "(#132001) Template name does not exist in the translation" } });
    const { buyer, order } = await placeCod();
    const { token } = await admin();

    const failed = await api().get(`/api/orders/${order._id}`).set(bearer(token));
    expect(failed.body.data.whatsappUpdates[0]).toMatchObject({
      status: "failed",
      error: "(#132001) Template name does not exist in the translation",
      text: expect.stringContaining("thank you for your order"),
    });

    expect((await api().post(`/api/orders/${order._id}/whatsapp/placed/resend`).set(bearer(buyer.token))).status).toBe(403);

    global.fetch = answer(200, { messages: [{ id: "wamid.XYZ" }] });
    const resent = await api().post(`/api/orders/${order._id}/whatsapp/placed/resend`).set(bearer(token));
    expect(resent.status).toBe(200);
    expect(resent.body.data.whatsappUpdates[0]).toMatchObject({ status: "sent", attempts: 2, error: null });

    const again = await api().post(`/api/orders/${order._id}/whatsapp/placed/resend`).set(bearer(token));
    expect(again.status).toBe(400);
    expect(again.body.message).toBe("This update has already gone out");
    expect((await api().post(`/api/orders/${order._id}/whatsapp/shipped/resend`).set(bearer(token))).status).toBe(404);
  });

  it("never fails the order when WhatsApp cannot be reached", async () => {
    global.fetch = jest.fn(async () => {
      throw new Error("getaddrinfo ENOTFOUND graph.facebook.com");
    });
    const { order } = await placeCod();
    expect(order.orderStatus).toBe("pending");
    expect((await Notification.findOne({ orderId: order._id, channel: "whatsapp" }).lean()).status).toBe("failed");
  });
});

describe("in production without WhatsApp set up", () => {
  const env = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = env;
  });

  it("sends nothing, marks the update skipped and hides the option", async () => {
    const shop = await seedShop();
    const buyer = await shopper([[shop.tan, 1]]);
    process.env.NODE_ENV = "production";
    const order = (await buyer.placeOrder({ whatsappUpdates: true })).body.data;
    await settleOrderUpdates();

    expect(outbox).toEqual([]);
    expect((await Notification.findOne({ orderId: order._id, channel: "whatsapp" }).lean()).status).toBe("skipped");
    expect((await api().get("/api/settings")).body.data.features).toEqual({ whatsappUpdates: false, courierBooking: false, onlinePayment: null });
  });
});
