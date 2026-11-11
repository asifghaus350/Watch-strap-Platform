const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const mailer = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { orderDeliveryEstimate, deliveryWindowText } = require("../src/modules/shipping/delivery.service");

beforeAll(db.connect);
afterEach(async () => {
  await settleOrderUpdates();
  await db.clear();
});
afterAll(db.disconnect);

// Monday 16 Nov 2026, 10 am in India (before the 2 pm cut-off).
const MONDAY_MORNING = new Date("2026-11-16T04:30:00Z");

describe("expected delivery of an order", () => {
  it("counts from now before it ships, from the shipping day after, and stops once it arrives", () => {
    const order = { orderStatus: "confirmed", shippingAddress: { postalCode: "560001" }, statusHistory: [] };
    expect(orderDeliveryEstimate(order, MONDAY_MORNING)).toEqual({ from: "2026-11-18", by: "2026-11-19" });

    // Shipped on the Saturday: Sunday is skipped.
    const shipped = { ...order, orderStatus: "shipped", statusHistory: [{ status: "shipped", at: new Date("2026-11-21T04:30:00Z") }] };
    expect(orderDeliveryEstimate(shipped, MONDAY_MORNING)).toEqual({ from: "2026-11-24", by: "2026-11-25" });

    // A remote PIN (the north-east) takes 5 to 8 working days.
    expect(orderDeliveryEstimate({ ...order, shippingAddress: { postalCode: "791001" } }, MONDAY_MORNING)).toEqual({ from: "2026-11-21", by: "2026-11-25" });

    for (const orderStatus of ["delivered", "cancelled", "returned"]) expect(orderDeliveryEstimate({ ...order, orderStatus }, MONDAY_MORNING)).toBeNull();
    expect(orderDeliveryEstimate({ ...order, shippingAddress: { postalCode: "12" } }, MONDAY_MORNING)).toBeNull();

    expect(deliveryWindowText({ from: "2026-11-18", by: "2026-11-19" })).toBe("between Wed, 18 Nov and Thu, 19 Nov");
    expect(deliveryWindowText({ from: "2026-11-18", by: "2026-11-18" })).toBe("on Wed, 18 Nov");
  });

  it("is in the order email, on the order page and on Track order, and leaves once delivered", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    mailer.outbox.length = 0;
    const order = (await buyer.placeOrder()).body.data;
    await settleOrderUpdates();

    const email = mailer.outbox.find((item) => item.subject.startsWith(`Order ${order.orderNumber} is placed`));
    expect(email.text).toMatch(/Expected delivery between \w{3}, \d{1,2} \w{3} and \w{3}, \d{1,2} \w{3}\./);

    const detail = (await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data;
    expect(detail.expectedDelivery).toEqual({ from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), by: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });

    const tracked = await api().post("/api/orders/track").send({ orderNumber: order.orderNumber, contact: buyer.user.email });
    expect(tracked.body.data.expectedDelivery).toEqual(detail.expectedDelivery);
    expect(tracked.body.data.returns).toEqual([]);

    const { setStatus } = await admin();
    for (const status of ["confirmed", "processing", "shipped", "delivered"]) await setStatus(order._id, status);
    expect((await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data.expectedDelivery).toBeNull();
  });
});
