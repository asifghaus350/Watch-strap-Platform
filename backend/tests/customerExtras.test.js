const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Cart = require("../src/models/Cart");
const CreditNote = require("../src/models/CreditNote");
const Invoice = require("../src/models/Invoice");
const Order = require("../src/models/Order");
const ProductVariant = require("../src/models/ProductVariant");
const StoreSettings = require("../src/models/StoreSettings");
const User = require("../src/models/User");
const { outbox: emails } = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { settleStaffAlerts } = require("../src/modules/notifications/staffAlerts.service");
const { sendCartReminders, reminderKey } = require("../src/modules/cart/cartReminder.service");
const ReturnRequest = require("../src/models/ReturnRequest");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);
beforeEach(() => {
  emails.length = 0;
});

const settle = async () => {
  await settleOrderUpdates();
  await settleStaffAlerts();
};

/** A customer with a delivered COD order: 2 × tan (₹999) and 1 × black (₹1,499). */
const deliveredOrder = async () => {
  const shop = await seedShop();
  const buyer = await shopper([
    [shop.tan, 2],
    [shop.black, 1],
  ]);
  const order = (await buyer.placeOrder()).body.data;
  const staff = await admin();
  for (const status of ["confirmed", "processing", "shipped", "delivered"]) await staff.setStatus(order._id, status);
  await settle();
  emails.length = 0;
  return { ...shop, buyer, staff, order };
};

const returnFlow = async ({ buyer, staff, order }, items, body = {}) => {
  const request = (await api().post(`/api/orders/${order._id}/returns`).set(bearer(buyer.token)).send({ items, reason: "damaged", details: "Arrived with a bent buckle" })).body.data;
  await api().patch(`/api/returns/${request._id}/approve`).set(bearer(staff.token)).send({});
  return (await api().patch(`/api/returns/${request._id}/complete`).set(bearer(staff.token)).send(body)).body.data;
};

describe("buy again (E49)", () => {
  it("puts the order back in the cart, capped at the stock, and says what was left out", async () => {
    const { buyer, order, tan, black } = await deliveredOrder();
    await ProductVariant.updateOne({ _id: black._id }, { stock: 0 });
    await Order.updateOne({ _id: order._id }, { $push: { items: { ...order.items[0], variantId: tan._id, sku: "OLD-VINTAGE", productName: "Old Seiko", kind: "watch", condition: "vintage", quantity: 1 } } });

    const first = await api().post(`/api/orders/${order._id}/buy-again`).set(bearer(buyer.token));
    expect(first.status).toBe(200);
    expect(first.body.message).toBe("2 items added to your cart");
    expect(first.body.data.added).toEqual([{ name: expect.stringMatching(/^Classic Tan/), quantity: 2, short: false }]);
    expect(first.body.data.skipped).toEqual([
      { name: expect.stringMatching(/^Classic Tan/), reason: "Out of stock" },
      { name: expect.stringMatching(/^Old Seiko/), reason: "Vintage pieces are one of a kind" },
    ]);
    expect(first.body.data.cart.items.map((line) => [line.sku, line.quantity])).toEqual([["CT-TAN", 2]]);

    // 3 left after the order: one more fits next to the 2 already in the cart.
    const second = await api().post(`/api/orders/${order._id}/buy-again`).set(bearer(buyer.token));
    expect(second.body.data.added).toEqual([{ name: expect.stringMatching(/^Classic Tan/), quantity: 1, short: true }]);
    const third = await api().post(`/api/orders/${order._id}/buy-again`).set(bearer(buyer.token));
    expect(third.body.message).toBe("Nothing from this order can be added now");
    expect(third.body.data.skipped[0]).toMatchObject({ reason: "Already in your cart" });
  });

  it("is only for the order's owner", async () => {
    const { order } = await deliveredOrder();
    const stranger = await createUser();
    expect((await api().post(`/api/orders/${order._id}/buy-again`).set(bearer(stranger.token))).status).toBe(404);
  });
});

describe("cart reminder emails (E50)", () => {
  const leftHoursAgo = (userId, hours) => Cart.collection.updateOne({ userId }, { $set: { updatedAt: new Date(Date.now() - hours * 60 * 60 * 1000) } });

  it("emails once after the hours in settings, again after a change, never for old carts", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);

    await leftHoursAgo(buyer.user._id, 2);
    expect(await sendCartReminders()).toBe(0); // 6 hours by default

    await leftHoursAgo(buyer.user._id, 7);
    expect(await sendCartReminders()).toBe(1);
    const [email] = emails.filter((item) => item.to === buyer.user.email);
    expect(email.subject).toBe("You left something in your cart · Watch Strap Co.");
    expect(email.text).toContain("1 × Classic Tan: ₹999");
    expect(email.text).toContain(`/cart-reminders/off?u=${buyer.user._id}&key=${reminderKey(buyer.user._id)}`);
    expect(email.headers["List-Unsubscribe"]).toContain("/cart-reminders/off");
    expect(await sendCartReminders()).toBe(0); // once

    await api().put(`/api/cart/items/${tan._id}`).set(bearer(buyer.token)).send({ quantity: 2 });
    await leftHoursAgo(buyer.user._id, 7);
    expect(await sendCartReminders()).toBe(1);

    await api().put(`/api/cart/items/${tan._id}`).set(bearer(buyer.token)).send({ quantity: 1 });
    await leftHoursAgo(buyer.user._id, 80); // left too long ago
    expect(await sendCartReminders()).toBe(0);
  });

  it("can be switched off in settings, from the email's link and in the profile", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    await leftHoursAgo(buyer.user._id, 7);

    await StoreSettings.create({ key: "store", cartReminders: false });
    expect(await sendCartReminders()).toBe(0);
    await StoreSettings.updateOne({ key: "store" }, { cartReminders: true, cartReminderHours: 3 });

    expect((await api().post("/api/cart/reminders/off").send({ userId: String(buyer.user._id), key: "0".repeat(32) })).status).toBe(400);
    const off = await api().post("/api/cart/reminders/off").send({ userId: String(buyer.user._id), key: reminderKey(buyer.user._id) });
    expect(off.body.message).toBe("Cart reminder emails are off");
    expect(await sendCartReminders()).toBe(0);

    const on = await api().put("/api/auth/profile").set(bearer(buyer.token)).send({ cartReminders: true });
    expect(on.body.data.user.cartReminders).toBe(true);
    expect(await sendCartReminders()).toBe(1);
  });

  it("leaves staff and closed accounts alone", async () => {
    const { tan } = await seedShop();
    const { user, token } = await createUser({ role: "operations" });
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: tan._id, quantity: 1 });
    await leftHoursAgo(user._id, 7);
    expect(await sendCartReminders()).toBe(0);
    expect(await User.countDocuments()).toBe(1);
  });
});

describe("GST credit notes (E51)", () => {
  it("issues one for a partial return, adding up to the refund, against the invoice", async () => {
    const flow = await deliveredOrder();
    const done = await returnFlow(flow, [{ index: 0, quantity: 1 }], { refundAmount: 90000 });
    expect(done.creditNote.number).toMatch(/^CN\/\d{2}-\d{2}\/00001$/);

    const note = await CreditNote.findOne({ returnId: done._id }).lean();
    const invoice = await Invoice.findOne({ orderId: flow.order._id }).lean();
    expect(note).toMatchObject({ invoiceNumber: invoice.number, orderNumber: flow.order.orderNumber, returnNumber: done.returnNumber });
    expect(note.lines).toHaveLength(1);
    expect(note.lines[0]).toMatchObject({ sku: "CT-TAN", quantity: 1, gross: 90000, rate: invoice.lines[0].rate });
    expect(note.totals.total).toBe(90000);
    expect(note.totals.taxable + note.totals.cgst + note.totals.sgst + note.totals.igst).toBe(90000);

    const pdf = await api().get(`/api/returns/${done._id}/credit-note`).set(bearer(flow.staff.token)).buffer();
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["content-disposition"]).toContain(`${note.number.replace(/\//g, "-")}.pdf`);
    const mine = await api().get(`/api/orders/${flow.order._id}/returns/${done._id}/credit-note`).set(bearer(flow.buyer.token));
    expect(mine.status).toBe(200);
    expect((await api().get(`/api/orders/${flow.order._id}`).set(bearer(flow.buyer.token))).body.data.returns[0].creditNoteNumber).toBe(note.number);

    // Asking again gives the same note.
    await api().get(`/api/returns/${done._id}/credit-note`).set(bearer(flow.staff.token));
    expect(await CreditNote.countDocuments()).toBe(1);
  });

  it("credits the whole invoice, delivery included, when the whole order comes back", async () => {
    const flow = await deliveredOrder();
    const done = await returnFlow(flow, [
      { index: 0, quantity: 2 },
      { index: 1, quantity: 1 },
    ]);
    const note = await CreditNote.findOne({ returnId: done._id }).lean();
    const invoice = await Invoice.findOne({ orderId: flow.order._id }).lean();
    expect(note.totals.total).toBe(flow.order.total);
    expect(note.lines.map((line) => line.gross)).toEqual(invoice.lines.filter((line) => line.gross > 0).map((line) => line.gross));
  });

  it("has none for an open return", async () => {
    const { buyer, staff, order } = await deliveredOrder();
    const request = (await api().post(`/api/orders/${order._id}/returns`).set(bearer(buyer.token)).send({ items: [{ index: 0, quantity: 1 }], reason: "changed_mind" })).body.data;
    const res = await api().get(`/api/returns/${request._id}/credit-note`).set(bearer(staff.token));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("A credit note is made once the return is complete with a refund");
  });
});

describe("an order marked returned on its own page", () => {
  it("records the return and credits the whole invoice, delivery included", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data; // ₹999 + ₹99 delivery
    const staff = await admin();
    for (const status of ["confirmed", "processing", "shipped", "delivered", "returned"]) await staff.setStatus(order._id, status);

    const [request] = await ReturnRequest.find({ orderId: order._id }).lean();
    expect(request).toMatchObject({ status: "completed", wholeOrder: true, reason: "other", refundAmount: order.total, items: [{ sku: "CT-TAN", quantity: 1 }] });
    const note = await CreditNote.findOne({ returnId: request._id }).lean();
    expect(note.totals.total).toBe(order.total);
    expect(note.lines.map((line) => [line.sku, line.gross])).toEqual([
      ["CT-TAN", 99900],
      ["", 9900],
    ]);
    const mine = (await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data.returns;
    expect(mine).toMatchObject([{ status: "completed", creditNoteNumber: note.number }]);
  });

  it("after a partial return, credits only what was still out", async () => {
    const flow = await deliveredOrder();
    const first = await returnFlow(flow, [{ index: 0, quantity: 1 }], { refundAmount: 90000 });
    await flow.staff.setStatus(flow.order._id, "returned");

    const second = await ReturnRequest.findOne({ orderId: flow.order._id, _id: { $ne: first._id } }).lean();
    expect(second).toMatchObject({ wholeOrder: true, refundAmount: flow.order.total - 90000 });
    expect(second.items.map((item) => [item.sku, item.quantity])).toEqual([
      ["CT-TAN", 1],
      ["CT-BLK", 1],
    ]);
    const note = await CreditNote.findOne({ returnId: second._id }).lean();
    expect(note.totals.total).toBe(flow.order.total - 90000);
    expect(note.lines.map((line) => [line.sku, line.quantity])).toEqual([
      ["CT-TAN", 1],
      ["CT-BLK", 1],
    ]);
  });
});

describe("the owner closes a customer's account on request", () => {
  const close = (token, id) => api().post(`/api/users/${id}/close`).set(bearer(token));

  it("deletes the personal details, keeps the orders and logs who did it", async () => {
    const { order, buyer, staff } = await deliveredOrder();
    const closed = await close(staff.token, buyer.user._id);
    expect(closed.status).toBe(200);
    expect(closed.body.message).toBe("The account of Test User is closed");
    expect(closed.body.data).toEqual({ keptOrders: 1, closedName: "Test User" });

    const shell = await User.findById(buyer.user._id).lean();
    expect(shell).toMatchObject({ name: "Former customer", isActive: false });
    expect(shell).not.toHaveProperty("email");
    expect(await Order.countDocuments({ _id: order._id })).toBe(1);
    expect(emails.some((email) => email.to === buyer.user.email && email.subject.includes("account is closed"))).toBe(true);
    expect((await api().get("/api/auth/profile").set(bearer(buyer.token))).status).toBe(401);
    expect((await close(staff.token, buyer.user._id)).body.message).toBe("This account is already closed");

    await new Promise((resolve) => setTimeout(resolve, 50));
    const [entry] = await ActivityLog.find({ action: "user.close" }).lean();
    expect(entry.summary).toBe("Closed the account of Test User at their request");
  });

  it("is for the owner only, never a staff account, and waits for open orders", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    const staff = await admin();
    const { user: ops, token: opsToken } = await createUser({ role: "operations" });

    expect((await close(opsToken, buyer.user._id)).status).toBe(403);
    expect((await close(staff.token, ops._id)).body.message).toBe("Change this account's role to customer before closing it");
    const blocked = await close(staff.token, buyer.user._id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toBe(`Order ${order.orderNumber} is still on its way. Close the account once it is delivered or cancelled.`);
  });
});
