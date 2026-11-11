const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, coupon, shopper, admin, stockOf } = require("./shopFixtures");
const Order = require("../src/models/Order");
const User = require("../src/models/User");
const Promotion = require("../src/models/Promotion");
const Payment = require("../src/models/Payment");
const mailer = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");

beforeAll(db.connectReplSet);
afterEach(async () => {
  await settleOrderUpdates();
  await db.clear();
});
afterAll(db.disconnect);

const ADDRESS = {
  fullName: "Meera Iyer",
  phone: "+91 98450 12345",
  addressLine1: "4 Lake View Road",
  city: "Chennai",
  state: "Tamil Nadu",
  postalCode: "600 017",
};

const guestOrder = (body, key) => {
  const req = api().post("/api/orders/guest");
  if (key) req.set("Idempotency-Key", key);
  return req.send({ email: "Meera@Example.com", paymentMethod: "cod", ...ADDRESS, ...body });
};

describe("guest checkout (D44)", () => {
  it("prices a browser cart and places an order without an account", async () => {
    const { tan, black } = await seedShop();
    const items = [
      { variantId: tan._id, quantity: 1 },
      { variantId: black._id, quantity: 1 },
      { variantId: tan._id, quantity: 1 }, // the same strap twice: one line
    ];

    const quote = await api().post("/api/orders/guest/quote").send({ items });
    expect(quote.status).toBe(200);
    expect(quote.body.data.summary).toMatchObject({ subtotal: 349700, itemCount: 3 });

    const res = await guestOrder({ items });
    expect(res.status).toBe(201);
    const { order, guestToken } = res.body.data;
    expect(order).toMatchObject({
      guestEmail: "meera@example.com",
      total: 349700,
      shippingAddress: { fullName: "Meera Iyer", phone: "9845012345", postalCode: "600017", country: "India" },
      actions: { canCancel: true, canPay: false },
    });
    expect(await stockOf(tan)).toBe(3);

    // The order belongs to a guest user nobody can sign in to.
    const guest = await User.findById((await Order.findById(order._id)).userId).lean();
    expect(guest).toMatchObject({ isGuest: true, guestEmail: "meera@example.com", name: "Meera Iyer" });
    expect(guest.email).toBeUndefined();
    expect(guest.phone).toBeUndefined();

    // The token opens the order (and its payment), nothing else.
    expect((await api().get(`/api/orders/${order._id}`).set(bearer(guestToken))).status).toBe(200);
    const elsewhere = await api().get("/api/addresses").set(bearer(guestToken));
    expect(elsewhere.status).toBe(403);
    expect((await api().get("/api/auth/profile").set(bearer(guestToken))).status).toBe(403);
  });

  it("checks the address and email like the account checkout", async () => {
    const { tan } = await seedShop();
    const res = await guestOrder({ items: [{ variantId: tan._id, quantity: 1 }], email: "not-an-email", postalCode: "12", phone: "12345" });

    expect(res.status).toBe(400);
    const fields = Object.fromEntries(res.body.errors.map((error) => [error.field, error.message]));
    expect(fields).toMatchObject({
      email: "Enter a valid email address",
      postalCode: "Enter a valid 6-digit PIN code",
      phone: "Enter a valid 10-digit Indian mobile number",
    });

    const empty = await guestOrder({ items: [] });
    expect(empty.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });

  it("returns the same order for a retried checkout", async () => {
    const { tan } = await seedShop();
    const items = [{ variantId: tan._id, quantity: 1 }];

    const first = await guestOrder({ items }, "guest-retry-0001");
    const again = await guestOrder({ items }, "guest-retry-0001");

    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.data.order._id).toBe(first.body.data.order._id);
    expect(again.body.data.guestToken).toEqual(expect.any(String));
    expect(await Order.countDocuments()).toBe(1);
    expect(await User.countDocuments({ isGuest: true })).toBe(1);
    expect(await stockOf(tan)).toBe(4);
  });

  it("removes the guest user when the order cannot be placed", async () => {
    const { tan } = await seedShop();
    const res = await guestOrder({ items: [{ variantId: tan._id, quantity: 6 }] }); // 5 in stock

    expect(res.status).toBe(409);
    expect(await User.countDocuments()).toBe(0);
  });

  it("pays online with the guest token", async () => {
    const { tan } = await seedShop();
    const { order, guestToken } = (await guestOrder({ items: [{ variantId: tan._id, quantity: 1 }], paymentMethod: "mock" })).body.data;
    expect(order.actions.canPay).toBe(true);

    const attempt = await api().post("/api/payments/create").set(bearer(guestToken)).send({ orderId: order._id });
    expect(attempt.status).toBe(201);
    const verify = await api()
      .post("/api/payments/verify")
      .set(bearer(guestToken))
      .send({ paymentId: attempt.body.data.paymentId, providerOrderId: attempt.body.data.providerOrderId, outcome: "success" });

    expect(verify.body.data.payment.status).toBe("paid");
    expect((await Order.findById(order._id)).orderStatus).toBe("confirmed");
  });

  it("counts per-customer limits by the guest's email, and never gives signup offers", async () => {
    const { tan } = await seedShop();
    await coupon({ perUserLimit: 1 });
    await Promotion.create({ name: "Welcome", title: "Welcome 10%", type: "signup", percentOff: 10, isActive: true });
    const items = [{ variantId: tan._id, quantity: 1 }];

    const quote = await api().post("/api/orders/guest/quote").send({ items });
    expect(quote.body.data.summary.promotionDiscount).toBe(0);

    expect((await guestOrder({ items, couponCode: "SAVE10" })).status).toBe(201);
    const second = await guestOrder({ items, couponCode: "save10", email: "MEERA@example.com" });
    expect(second.status).toBe(400);
    expect(second.body.message).toBe("You have already used this coupon");

    // The quote says so as soon as the email is known.
    const known = await api().post("/api/orders/guest/quote").send({ items, couponCode: "SAVE10", email: "meera@example.com" });
    expect(known.status).toBe(400);
    expect((await guestOrder({ items, couponCode: "SAVE10", email: "other@example.com" })).status).toBe(201);
  });

  it("shows guests apart in the admin and leaves them out of the sign-up count", async () => {
    const { tan } = await seedShop();
    await guestOrder({ items: [{ variantId: tan._id, quantity: 1 }] });
    const { token } = await admin();

    const orders = await api().get("/api/orders").query({ search: "meera@" }).set(bearer(token));
    expect(orders.body.data).toHaveLength(1);
    expect(orders.body.data[0].customer).toMatchObject({ name: "Meera Iyer", email: "meera@example.com", isGuest: true });

    const detail = await api().get(`/api/orders/${orders.body.data[0]._id}`).set(bearer(token));
    expect(detail.body.data.userId).toMatchObject({ email: "meera@example.com", isGuest: true });

    const customers = await api().get("/api/users").query({ search: "meera" }).set(bearer(token));
    expect(customers.body.data[0]).toMatchObject({ email: "meera@example.com", isGuest: true, orderCount: 1 });

    // One guest user per order: the plain list shows accounts only, "guest" lists the guests.
    const accounts = await api().get("/api/users").set(bearer(token));
    expect(accounts.body.data.some((user) => user.isGuest)).toBe(false);
    const guests = await api().get("/api/users").query({ role: "guest" }).set(bearer(token));
    expect(guests.body.data.map((user) => user.name)).toEqual(["Meera Iyer"]);

    const dashboard = await api().get("/api/admin/dashboard").set(bearer(token));
    expect(dashboard.body.data.customers).toEqual({ total: 0, newLast30Days: 0 });
  });
});

describe("track order (D44)", () => {
  it("finds an order by number and the email or mobile used for it", async () => {
    const { tan } = await seedShop();
    const { order } = (await guestOrder({ items: [{ variantId: tan._id, quantity: 1 }] })).body.data;
    const track = (body) => api().post("/api/orders/track").send(body);

    const byEmail = await track({ orderNumber: order.orderNumber.toLowerCase(), contact: " MEERA@example.com " });
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.data).toMatchObject({
      orderNumber: order.orderNumber,
      orderStatus: "pending",
      shippingAddress: { city: "Chennai", state: "Tamil Nadu", postalCode: "600017" },
      isGuestOrder: true,
    });
    // No street address, phone or payment ids.
    expect(byEmail.body.data.shippingAddress.addressLine1).toBeUndefined();
    expect(byEmail.body.data.payment).toBeUndefined();
    expect(byEmail.body.data.statusHistory[0]).toEqual({ status: "pending", note: "Order placed", at: expect.any(String) });

    expect((await track({ orderNumber: order.orderNumber, contact: "+91 98450-12345" })).status).toBe(200);

    const wrong = await track({ orderNumber: order.orderNumber, contact: "someone@example.com" });
    const unknown = await track({ orderNumber: "WS-260101-9999", contact: "meera@example.com" });
    expect(wrong.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("finds an account's order by the account email", async () => {
    const { tan } = await seedShop();
    const { placeOrder, user } = await shopper([[tan, 1]]);
    const order = (await placeOrder()).body.data;

    const res = await api().post("/api/orders/track").send({ orderNumber: order.orderNumber, contact: user.email });
    expect(res.status).toBe(200);
    expect(res.body.data.isGuestOrder).toBe(false);
  });

  it("refuses a badly formed request", async () => {
    const res = await api().post("/api/orders/track").send({ orderNumber: "12345", contact: "" });
    expect(res.status).toBe(400);
  });
});

it("an account token still opens the rest of the store", async () => {
  const { token } = await createUser();
  expect((await api().get("/api/addresses").set(bearer(token))).status).toBe(200);
});

describe("guest orders move into the account (D44)", () => {
  const placeAsGuest = async (email = "meera@example.com") => {
    const { tan } = await seedShop();
    return (await guestOrder({ items: [{ variantId: tan._id, quantity: 1 }], email })).body.data;
  };

  it("moves them at sign-in once the account's email is verified", async () => {
    const { order, guestToken } = await placeAsGuest();
    const guestUserId = (await Order.findById(order._id)).userId;
    const { user } = await createUser({ email: "Meera@Example.com", emailVerifiedAt: new Date() });

    const login = await api().post("/api/auth/login").send({ email: "meera@example.com", password: "Password123" });
    expect(login.body.data.claimedOrders).toBe(1);

    const mine = await api().get("/api/orders").set(bearer(login.body.data.token));
    expect(mine.body.data.map((item) => item.orderNumber)).toEqual([order.orderNumber]);
    const moved = await Order.findById(order._id).lean();
    expect(moved).toMatchObject({ userId: user._id, guestEmail: null });
    expect(String(moved.statusHistory[0].by)).toBe(String(user._id));
    expect(String((await Payment.findOne({ orderId: order._id })).userId)).toBe(String(user._id));
    // The guest user is gone, and with it the old order link.
    expect(await User.exists({ _id: guestUserId })).toBeNull();
    expect((await api().get(`/api/orders/${order._id}`).set(bearer(guestToken))).status).toBe(401);
    // Signing in again moves nothing more.
    expect((await api().post("/api/auth/login").send({ email: "meera@example.com", password: "Password123" })).body.data.claimedOrders).toBe(0);
  });

  it("leaves them alone for an account whose email is not verified, then moves them when it is", async () => {
    await require("../src/models/StoreSettings").create({ key: "store", confirmEmails: true });
    const { order } = await placeAsGuest();
    mailer.outbox.length = 0;
    const register = await api().post("/api/auth/register").send({ name: "Meera Iyer", email: "meera@example.com", password: "Password123" });
    expect(register.status).toBe(201);

    const login = await api().post("/api/auth/login").send({ email: "meera@example.com", password: "Password123" });
    expect(login.body.data.claimedOrders).toBe(0);
    expect((await Order.findById(order._id)).guestEmail).toBe("meera@example.com");

    const link = mailer.outbox.find((email) => email.subject.startsWith("Confirm your email")).text.match(/token=([a-f0-9]{64})/)[1];
    const verified = await api().post("/api/auth/verify-email").send({ token: link });
    expect(verified.body.data.claimedOrders).toBe(1);
    expect((await Order.findById(order._id)).guestEmail).toBeNull();
  });
});
