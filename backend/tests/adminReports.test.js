const mongoose = require("mongoose");

const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, coupon, shopper, admin } = require("./shopFixtures");
const Order = require("../src/models/Order");
const ProductVariant = require("../src/models/ProductVariant");
const User = require("../src/models/User");
const { csvCell } = require("../src/modules/admin/report.service");
const { istDateString, addDays } = require("../src/utils/indiaTime");
const storeDefaults = require("../src/config/storeDefaults");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const DAY = 24 * 60 * 60 * 1000;

/** Places an order for a new customer and optionally moves it back in time. */
const placeFor = async (lines, { at, paymentMethod = "cod", couponCode, name } = {}) => {
  const buyer = await shopper(lines);
  if (name) await User.updateOne({ _id: buyer.user._id }, { name });
  const res = await buyer.placeOrder({ paymentMethod, couponCode });
  expect(res.status).toBe(201);
  // The raw driver needs a real ObjectId (Mongoose casts strings, the driver does not).
  if (at) await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(res.body.data._id) }, { $set: { createdAt: at } });
  return { ...buyer, order: res.body.data };
};

const payOnline = async ({ token, order }) => {
  const started = await api().post("/api/payments/create").set(bearer(token)).send({ orderId: order._id });
  const { paymentId, providerOrderId } = started.body.data;
  await api().post("/api/payments/verify").set(bearer(token)).send({ paymentId, providerOrderId, outcome: "success" });
};

describe("GET /api/admin/dashboard", () => {
  it("counts COD orders and paid online orders, not unpaid or cancelled ones", async () => {
    const { tan, black } = await seedShop();
    const { token, setStatus } = await admin();

    await placeFor([[tan, 1]]); // COD ₹999 + ₹99 shipping → counted
    const paid = await placeFor([[black, 2]], { paymentMethod: "mock" }); // ₹2,998 → counted once paid
    await payOnline(paid);
    await placeFor([[black, 1]], { paymentMethod: "mock" }); // unpaid → not counted
    const cancelled = await placeFor([[tan, 1]]);
    await setStatus(cancelled.order._id, "cancelled"); // not counted

    const res = await api().get("/api/admin/dashboard").set(bearer(token));

    expect(res.status).toBe(200);
    const { sales, needsAction, revenueByDay, topProducts, recentOrders, customers } = res.body.data;
    const expected = 99900 + storeDefaults.shippingFee + 299800;
    expect(sales.today).toEqual({ orders: 2, revenue: expected });
    expect(sales.last30Days).toMatchObject({ orders: 2, revenue: expected, averageOrderValue: 204800 });
    // The paid online order was confirmed by its payment: it is waiting to be packed.
    expect(needsAction).toEqual({ toConfirm: 1, toPack: 1, toShip: 0, awaitingPayment: 1, reviewsToModerate: 0, photosToModerate: 0, supportWaiting: 0, returnsToDecide: 0, returnsToReceive: 0 });

    expect(revenueByDay).toHaveLength(30);
    expect(revenueByDay.at(-1)).toEqual({ date: istDateString(), orders: 2, revenue: expected });

    expect(topProducts).toEqual([
      expect.objectContaining({ name: "Classic Tan", units: 3, revenue: 99900 + 299800 }),
    ]);
    expect(recentOrders).toHaveLength(4);
    expect(recentOrders[0].customer.email).toMatch(/@example\.com$/);
    expect(customers).toEqual({ total: 4, newLast30Days: 4 });
  });

  it("compares the last 30 days with the 30 days before", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    await placeFor([[tan, 1]], { at: new Date(Date.now() - 40 * DAY) });
    await placeFor([[tan, 2]]);

    const res = await api().get("/api/admin/dashboard").set(bearer(token));

    const { last30Days } = res.body.data.sales;
    expect(last30Days.orders).toBe(1);
    expect(last30Days.ordersChange).toBe(0);
    // ₹2,097 (₹1,998 + ₹99 shipping, ₹1 under free delivery) vs ₹1,098 (₹999 + ₹99)
    expect(last30Days.revenueChange).toBe(91);
  });

  it("lists low-stock variants", async () => {
    const { black } = await seedShop();
    const { token } = await admin();
    await ProductVariant.updateOne({ _id: black._id }, { stock: 2 });

    const res = await api().get("/api/admin/dashboard").set(bearer(token));

    expect(res.body.data.lowStock.count).toBe(2); // tan (5 ≤ 5) and black (2 ≤ 5)
    expect(res.body.data.lowStock.items.map((item) => item.sku)).toEqual(["CT-BLK", "CT-TAN"]);
  });

  it("is for admins only", async () => {
    const customer = await createUser();

    expect((await api().get("/api/admin/dashboard")).status).toBe(401);
    expect((await api().get("/api/admin/dashboard").set(bearer(customer.token))).status).toBe(403);
  });
});

describe("GET /api/admin/reports/sales", () => {
  it("totals a period, splits it by payment method and ranks products", async () => {
    const { tan, black } = await seedShop();
    await coupon({ code: "FLAT100", discountType: "fixed", discountValue: 10000 });
    const { token, setStatus } = await admin();

    await placeFor([[tan, 2]], { couponCode: "FLAT100" }); // 199800 − 10000 + 9900 shipping
    const paid = await placeFor([[black, 1]], { paymentMethod: "mock" }); // 149900 + 9900 shipping (under ₹1,999)
    await payOnline(paid);
    const returned = await placeFor([[black, 2]]);
    for (const status of ["confirmed", "processing", "shipped", "delivered", "returned"]) {
      await setStatus(returned.order._id, status);
    }

    const today = istDateString();
    const res = await api().get(`/api/admin/reports/sales?from=${addDays(today, -6)}&to=${today}`).set(bearer(token));

    expect(res.status).toBe(200);
    const { range, summary, byDay, byPaymentMethod, topProducts } = res.body.data;
    expect(range).toEqual({ from: addDays(today, -6), to: today });
    expect(summary).toEqual({
      orders: 2,
      units: 3,
      grossSales: 199800 + 149900,
      discounts: 10000,
      shipping: 2 * storeDefaults.shippingFee,
      revenue: 199800 - 10000 + 149900 + 2 * storeDefaults.shippingFee,
      couponOrders: 1,
      cancelledOrders: 0,
      returnedOrders: 1,
      refunded: 299800,
      averageOrderValue: 179800, // ₹3,595 / 2 = ₹1,797.50, shown in whole rupees
    });
    expect(byDay).toHaveLength(7);
    expect(byPaymentMethod).toEqual([
      { method: "cod", orders: 1, revenue: 199800 - 10000 + storeDefaults.shippingFee },
      { method: "mock", orders: 1, revenue: 149900 + storeDefaults.shippingFee },
    ]);
    expect(topProducts[0]).toMatchObject({ name: "Classic Tan", units: 3 });
  });

  it("files orders under the Indian calendar day", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    // 30 Sep 2026, 00:30 in India is still 29 Sep in UTC.
    await placeFor([[tan, 1]], { at: new Date("2026-09-29T19:00:00.000Z") });

    const res = await api().get("/api/admin/reports/sales?from=2026-09-29&to=2026-09-30").set(bearer(token));

    expect(res.body.data.byDay.map((day) => [day.date, day.orders])).toEqual([
      ["2026-09-29", 0],
      ["2026-09-30", 1],
    ]);
  });

  it("downloads every order in the period as CSV, safe for Excel", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    await placeFor([[tan, 1]], { name: 'Rao, "Asha"', at: new Date("2026-09-10T06:00:00.000Z") });
    await placeFor([[tan, 1]], { name: "=HYPERLINK(1)", at: new Date("2026-09-11T06:00:00.000Z") });

    const res = await api().get("/api/admin/reports/sales?from=2026-09-01&to=2026-09-30&format=csv").set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/csv/);
    expect(res.headers["content-disposition"]).toBe('attachment; filename="sales-2026-09-01-to-2026-09-30.csv"');
    const lines = res.text.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe(
      "Date (IST),Order number,Customer,Email,Mobile,Status,Payment method,Payment status,Items,Subtotal (INR),Promotion discount (INR),Coupon discount (INR),Coupon,Shipping (INR),Total (INR),Refunded for returns (INR),Counted in revenue"
    );
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^2026-09-10,WS-\d{6}-\d{4},"Rao, ""Asha""",/);
    expect(lines[1]).toMatch(/,cod,pending,1,999\.00,0\.00,0\.00,,99\.00,1098\.00,0\.00,yes$/);
    expect(lines[2]).toContain(",'=HYPERLINK(1),");
  });

  it("defaults to the last 30 days and rejects bad periods", async () => {
    const { token } = await admin();
    const get = (query) => api().get(`/api/admin/reports/sales${query}`).set(bearer(token));

    const plain = await get("");
    expect(plain.body.data.range).toEqual({ from: addDays(istDateString(), -29), to: istDateString() });
    expect(plain.body.data.summary.orders).toBe(0);

    expect((await get("?from=2026-02-30&to=2026-03-01")).status).toBe(400);
    expect((await get("?from=2026-09-30&to=2026-09-01")).status).toBe(400);
    expect((await get("?from=2024-01-01&to=2026-01-01")).status).toBe(400);
    expect((await get("?from=30-09-2026")).status).toBe(400);
  });
});

describe("csvCell", () => {
  it("quotes commas, quotes and line breaks and defuses formulas", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell("+91 98765")).toBe("'+91 98765");
    expect(csvCell(null)).toBe("");
  });
});
