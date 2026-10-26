const jwt = require("jsonwebtoken");

const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Address = require("../src/models/Address");
const Cart = require("../src/models/Cart");
const Order = require("../src/models/Order");
const Review = require("../src/models/Review");
const Subscriber = require("../src/models/Subscriber");
const User = require("../src/models/User");
const Wishlist = require("../src/models/Wishlist");
const { outbox: emails } = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { settleStaffAlerts } = require("../src/modules/notifications/staffAlerts.service");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);
beforeEach(() => {
  emails.length = 0;
});

const close = (token, body = {}) => api().delete("/api/auth/account").set(bearer(token)).send(body);

/** A token for this user issued `minutesAgo` minutes ago. */
const tokenFrom = (user, minutesAgo) =>
  jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion, jti: `old-${minutesAgo}`, iat: Math.floor(Date.now() / 1000) - minutesAgo * 60 }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

describe("closing an account", () => {
  it("asks for the password, deletes what is personal, keeps the orders and signs out everywhere", async () => {
    const { tan, black, product } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    const staff = await admin();
    for (const status of ["confirmed", "processing", "shipped", "delivered"]) await staff.setStatus(order._id, status);
    await api().post("/api/cart/items").set(bearer(buyer.token)).send({ variantId: black._id, quantity: 1 });
    await api().post(`/api/wishlist/${product._id}`).set(bearer(buyer.token));
    await Subscriber.create({ email: buyer.user.email });
    await Review.create({ userId: buyer.user._id, orderId: order._id, productId: product._id, variantId: tan._id, rating: 5, title: "Lovely strap", content: "Soft leather and well made.", status: "approved" });
    await settleOrderUpdates();
    await settleStaffAlerts();
    emails.length = 0;

    const wrong = await close(buyer.token, { password: "Nope12345" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.message).toBe("The password is not right");

    const closed = await close(buyer.token, { password: "Password123" });
    expect(closed.status).toBe(200);
    expect(closed.body.data).toEqual({ keptOrders: 1 });

    const shell = await User.findById(buyer.user._id).select("+password").lean();
    expect(shell).toMatchObject({ name: "Former customer", isActive: false });
    expect(shell.deletedAt).toBeInstanceOf(Date);
    for (const field of ["email", "phone", "password", "googleId"]) expect(shell).not.toHaveProperty(field);
    expect(await Address.countDocuments({ userId: buyer.user._id })).toBe(0);
    expect(await Cart.countDocuments({ userId: buyer.user._id })).toBe(0);
    expect(await Wishlist.countDocuments({ userId: buyer.user._id })).toBe(0);
    expect(await Subscriber.countDocuments({ email: buyer.user.email })).toBe(0);
    expect(await Order.countDocuments({ userId: buyer.user._id })).toBe(1);

    // Signed out, cannot sign in again, and the email is free for a new account.
    expect((await api().get("/api/auth/profile").set(bearer(buyer.token))).status).toBe(401);
    expect((await api().post("/api/auth/login").send({ email: buyer.user.email, password: "Password123" })).status).toBe(401);
    expect((await api().post("/api/auth/register").send({ name: "Asha Again", email: buyer.user.email, password: "Password123" })).status).toBe(201);

    const [note] = emails.filter((email) => email.to === buyer.user.email && email.subject.includes("account is closed"));
    expect(note.text).toContain("We keep the records of your 1 order");

    // The review stays, without a name.
    const reviews = (await api().get(`/api/products/${product._id}/reviews`)).body.data.items;
    expect(reviews.map((review) => review.author)).toEqual(["Verified buyer"]);
  });

  it("waits for open orders, and leaves staff accounts to the owner", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    const blocked = await close(buyer.token, { password: "Password123" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toBe(`Order ${order.orderNumber} is still on its way. You can close your account once it is delivered or cancelled.`);

    const { token } = await createUser({ role: "operations" });
    expect((await close(token, { password: "Password123" })).status).toBe(403);
  });

  it("without a password, needs a sign-in from the last 15 minutes", async () => {
    const { user } = await createUser({ email: undefined, password: undefined, phone: "9876500011" });
    expect((await close(tokenFrom(user, 20))).status).toBe(403);
    const closed = await close(tokenFrom(user, 2));
    expect(closed.status).toBe(200);
    expect(await User.findById(user._id).lean()).not.toHaveProperty("phone");
  });
});
