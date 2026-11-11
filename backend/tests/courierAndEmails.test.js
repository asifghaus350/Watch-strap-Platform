const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Notification = require("../src/models/Notification");
const Order = require("../src/models/Order");
const Address = require("../src/models/Address");
const { outbox: emails } = require("../src/modules/email/mailer");
const { outbox: texts } = require("../src/modules/notifications/sms");
const { outbox: whatsapps } = require("../src/modules/notifications/whatsapp");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const shiprocket = require("../src/modules/shipping/shiprocket");
const StoreSettings = require("../src/models/StoreSettings");
const { settleStaffAlerts } = require("../src/modules/notifications/staffAlerts.service");

beforeAll(db.connect);
afterEach(async () => {
  await settleOrderUpdates();
  await settleStaffAlerts();
  await db.clear();
  jest.restoreAllMocks();
  delete process.env.SMS_PROVIDER;
  delete process.env.SHIPROCKET_EMAIL;
  delete process.env.SHIPROCKET_PASSWORD;
  delete process.env.SHIPROCKET_WEBHOOK_TOKEN;
  shiprocket.forgetToken();
});
afterAll(db.disconnect);
beforeEach(async () => {
  // These tests count the customer's emails; the team's alerts have their own (staffAlerts.test.js).
  await StoreSettings.create({ key: "store", alertNewOrders: false, alertLowStock: false });
  emails.length = 0;
  texts.length = 0;
  whatsapps.length = 0;
});

const placeCod = async (body = {}) => {
  const shop = await seedShop();
  const buyer = await shopper([[shop.tan, 1]]);
  const order = (await buyer.placeOrder(body)).body.data;
  await settleOrderUpdates();
  return { shop, buyer, order };
};

const moveTo = async (token, orderId, statuses) => {
  let res;
  for (const [status, extra] of statuses) {
    res = await api().patch(`/api/orders/${orderId}/status`).set(bearer(token)).send({ status, ...extra });
    expect(res.status).toBe(200);
  }
  await settleOrderUpdates();
  return res.body.data;
};

describe("order emails (D43)", () => {
  it("emails the account every update, with the order's straps, total and link", async () => {
    const { buyer, order } = await placeCod();

    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: buyer.user.email, subject: `Order ${order.orderNumber} is placed · Watch Strap Co.` });
    expect(emails[0].text).toContain(`Thank you for order ${order.orderNumber}: Classic Tan (20mm) × 1.`);
    expect(emails[0].text).toContain("Total ₹1,098, to pay in cash or by UPI when it arrives.");
    expect(emails[0].text).toContain(`See your order: http://localhost:5173/account/orders/${order._id}`);
    expect(emails[0].html).toContain("Thank you for your order");

    const { token } = await admin();
    const detail = await moveTo(token, order._id, [["confirmed"], ["processing"], ["shipped", { shipment: { courier: "Delhivery", awb: "DL12345678", trackingUrl: "https://www.delhivery.com/track/package/DL12345678" } }]]);
    expect(detail.shipment).toMatchObject({ provider: "manual", courier: "Delhivery", awb: "DL12345678" });

    const shipped = emails.find((email) => email.subject.startsWith(`Order ${order.orderNumber} has shipped`));
    expect(shipped.text).toContain("Delhivery, tracking number DL12345678.");
    expect(shipped.text).toContain("Track your parcel: https://www.delhivery.com/track/package/DL12345678");

    const after = (await api().get(`/api/orders/${order._id}`).set(bearer(token))).body.data;
    expect(after.orderUpdates.map((update) => `${update.channel}:${update.event}:${update.status}`)).toEqual(["email:placed:logged", "email:shipped:logged"]);
  });

  it("emails a guest at their checkout email, with a Track order link", async () => {
    const { tan } = await seedShop();
    const res = await api()
      .post("/api/orders/guest")
      .send({ items: [{ variantId: tan._id, quantity: 1 }], email: "meera@example.com", fullName: "Meera Iyer", phone: "9845012345", addressLine1: "4 Lake View Road", city: "Chennai", state: "Tamil Nadu", postalCode: "600017", paymentMethod: "cod" });
    await settleOrderUpdates();

    const { order } = res.body.data;
    expect(emails).toEqual([expect.objectContaining({ to: "meera@example.com" })]);
    expect(emails[0].text).toContain(`http://localhost:5173/track-order?order=${order.orderNumber}`);
  });

  it("sends no email to an account with only a phone", async () => {
    const { tan } = await seedShop();
    const { user, token } = await createUser({ email: undefined, password: undefined, phone: "9811122233" });
    const address = await Address.create({ userId: user._id, fullName: "Kiran", phone: "9811122233", addressLine1: "1 Road", city: "Pune", state: "Maharashtra", postalCode: "411001" });
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: tan._id, quantity: 1 });
    await api().post("/api/orders").set(bearer(token)).send({ addressId: address._id, paymentMethod: "cod" });
    await settleOrderUpdates();

    expect(emails).toEqual([]);
  });

  it("sends an SMS when a provider is set up and the customer did not choose WhatsApp", async () => {
    process.env.SMS_PROVIDER = "test";
    const first = await placeCod();
    expect(texts).toEqual([expect.objectContaining({ to: "9876543210", event: "placed", params: ["Asha", first.order.orderNumber, "₹1,098", expect.stringMatching(/^between /), expect.any(String)] })]);

    await db.clear();
    texts.length = 0;
    await placeCod({ whatsappUpdates: true });
    expect(texts).toEqual([]);
    expect(whatsapps).toHaveLength(1);
  });

  it("lets staff send a failed email again", async () => {
    const { order } = await placeCod();
    await Notification.updateOne({ orderId: order._id, channel: "email" }, { $set: { status: "failed", error: "SMTP timeout" } });
    const { token } = await admin();

    const res = await api().post(`/api/orders/${order._id}/updates/email/placed/resend`).set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.orderUpdates.find((update) => update.channel === "email")).toMatchObject({ status: "logged", attempts: 2 });
    expect(emails).toHaveLength(2);
  });
});

describe("courier details (D43)", () => {
  it("lets staff type in or correct the parcel, and shows it on Track order", async () => {
    const { buyer, order } = await placeCod();
    const { token } = await admin();

    const early = await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(token)).send({ courier: "Blue Dart", awb: "BD99887766" });
    expect(early.status).toBe(400); // still pending

    await moveTo(token, order._id, [["confirmed"]]);
    const bad = await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(token)).send({ awb: "no spaces!", trackingUrl: "javascript:alert(1)" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((error) => error.field).sort()).toEqual(["awb", "trackingUrl"]);

    const saved = await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(token)).send({ courier: "Blue Dart", awb: "BD99887766", trackingUrl: "" });
    expect(saved.body.data.shipment).toMatchObject({ provider: "manual", courier: "Blue Dart", awb: "BD99887766", trackingUrl: null });

    const tracked = await api().post("/api/orders/track").send({ orderNumber: order.orderNumber, contact: buyer.user.email });
    expect(tracked.body.data.shipment).toEqual({ courier: "Blue Dart", awb: "BD99887766", trackingUrl: null, lastStatus: null });

    const support = await createUser({ role: "support" });
    expect((await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(support.token)).send({ awb: "BD11111111" })).status).toBe(403);
  });
});

describe("Shiprocket (D43)", () => {
  const json = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

  const shiprocketFetch = () =>
    jest.spyOn(global, "fetch").mockImplementation(async (url) => {
      if (url.endsWith("/auth/login")) return json({ token: "sr-token" });
      if (url.endsWith("/orders/create/adhoc")) return json({ order_id: 5551, shipment_id: 7771, status: "NEW" });
      if (url.endsWith("/courier/assign/awb")) return json({ awb_assign_status: 1, response: { data: { awb_code: "141123221084922", courier_name: "Delhivery Surface" } } });
      throw new Error(`unexpected ${url}`);
    });

  it("books the parcel and keeps the courier and tracking number", async () => {
    process.env.SHIPROCKET_EMAIL = "api@example.com";
    process.env.SHIPROCKET_PASSWORD = "secret";
    const fetchMock = shiprocketFetch();
    const { order } = await placeCod();
    const { token } = await admin();
    expect((await api().get("/api/settings")).body.data.features.courierBooking).toBe(true);

    expect((await api().post(`/api/orders/${order._id}/shipment/book`).set(bearer(token))).status).toBe(400); // pending
    await moveTo(token, order._id, [["confirmed"]]);
    const res = await api().post(`/api/orders/${order._id}/shipment/book`).set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Booked with Delhivery Surface, tracking number 141123221084922");
    expect(res.body.data.shipment).toMatchObject({
      provider: "shiprocket",
      courier: "Delhivery Surface",
      awb: "141123221084922",
      trackingUrl: "https://shiprocket.co/tracking/141123221084922",
      shiprocketOrderId: "5551",
      shiprocketShipmentId: "7771",
    });

    const created = JSON.parse(fetchMock.mock.calls.find(([url]) => url.endsWith("/orders/create/adhoc"))[1].body);
    expect(created).toMatchObject({
      order_id: order.orderNumber,
      billing_customer_name: "Asha",
      billing_last_name: "Rao",
      billing_pincode: "560001",
      payment_method: "COD",
      order_items: [{ name: "Classic Tan (20mm)", sku: "CT-TAN", units: 1, selling_price: 999 }],
      sub_total: 999,
      shipping_charges: 99,
    });
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer sr-token");

    const again = await api().post(`/api/orders/${order._id}/shipment/book`).set(bearer(token));
    expect(again.status).toBe(409);
  });

  it("explains when Shiprocket refuses, and is off without its login", async () => {
    const { order } = await placeCod();
    const { token } = await admin();
    await moveTo(token, order._id, [["confirmed"]]);
    expect((await api().post(`/api/orders/${order._id}/shipment/book`).set(bearer(token))).body.message).toBe("Shiprocket is not set up on this store");

    process.env.SHIPROCKET_EMAIL = "api@example.com";
    process.env.SHIPROCKET_PASSWORD = "wrong";
    jest.spyOn(global, "fetch").mockResolvedValue(json({ message: "Invalid email and password combination" }, false, 403));
    const refused = await api().post(`/api/orders/${order._id}/shipment/book`).set(bearer(token));
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe("Shiprocket: Invalid email and password combination");
    expect((await Order.findById(order._id)).shipment).toBeNull();
  });

  it("moves the order along from the courier's tracking webhook", async () => {
    process.env.SHIPROCKET_WEBHOOK_TOKEN = "hook-secret";
    const { order } = await placeCod();
    const { token } = await admin();
    await moveTo(token, order._id, [["confirmed"]]);
    await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(token)).send({ courier: "Delhivery", awb: "141123221084922" });
    const hook = (body, key = "hook-secret") => api().post("/api/shipping/courier-updates").set("x-api-key", key).send(body);

    expect((await hook({ awb: "141123221084922", current_status: "DELIVERED" }, "wrong")).status).toBe(401);

    const transit = await hook({ awb: "141123221084922", current_status: "IN TRANSIT", current_timestamp: "2026-10-16 10:15:00" });
    expect(transit.body.data).toEqual({ known: true });
    let saved = await Order.findById(order._id).lean();
    expect(saved.orderStatus).toBe("shipped"); // confirmed → processing → shipped
    expect(saved.shipment.lastStatus).toBe("IN TRANSIT");
    expect(saved.statusHistory.at(-1)).toMatchObject({ status: "shipped", by: null, note: "Courier update: in transit" });

    await hook({ awb: "141123221084922", current_status: "Delivered" });
    await settleOrderUpdates();
    saved = await Order.findById(order._id).lean();
    expect(saved).toMatchObject({ orderStatus: "delivered", paymentStatus: "paid" });
    expect(emails.map((email) => email.subject.split(" · ")[0])).toEqual([
      `Order ${order.orderNumber} is placed`,
      `Order ${order.orderNumber} has shipped`,
      `Order ${order.orderNumber} was delivered`,
    ]);

    expect((await hook({ awb: "000000000", current_status: "DELIVERED" })).body.data).toEqual({ known: false });
  });
});
