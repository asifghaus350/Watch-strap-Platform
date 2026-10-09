const mongoose = require("mongoose");

const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const ActivityLog = require("../src/models/ActivityLog");
const Order = require("../src/models/Order");
const ProductVariant = require("../src/models/ProductVariant");
const Subscriber = require("../src/models/Subscriber");
const User = require("../src/models/User");

beforeAll(db.connect);
beforeEach(async () => {
  // Activity entries are written after the response; let earlier ones land first.
  await new Promise((resolve) => setTimeout(resolve, 50));
  await db.clear();
});
afterAll(db.disconnect);

/** The CSV rows without the byte-order mark. */
const linesOf = (res) => res.text.replace(/^﻿/, "").trim().split("\r\n");

const order = (fields) =>
  Order.collection.insertOne({
    orderNumber: `WS-261001-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    orderStatus: "delivered",
    paymentMethod: "cod",
    paymentStatus: "pending",
    items: [],
    subtotal: 100000,
    discount: 0,
    shippingFee: 0,
    total: 100000,
    promotions: [],
    createdAt: new Date(),
    ...fields,
  });

describe("GET /api/admin/exports/customers", () => {
  it("lists accounts with their orders and counted spend, using the list filters", async () => {
    const { token } = await createAdmin({ name: "Store Admin" });
    const { user: asha } = await createUser({ name: "Asha Rao", email: "asha@example.com" });
    await User.create({ name: "=Phone Only", phone: "9000000001", isActive: false });
    await order({ userId: asha._id, total: 249900 });
    await order({ userId: asha._id, total: 99900, orderStatus: "cancelled" });

    const res = await api().get("/api/admin/exports/customers?role=customer").set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="customers-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers["x-row-count"]).toBe("2");
    const lines = linesOf(res);
    expect(lines[0]).toBe("Name,Email,Mobile,Role,Active,Joined (IST),Last sign-in (IST),Orders,Spent (INR),Last order (IST)");
    // Newest first; a formula-like name is made safe for Excel.
    expect(lines[1]).toMatch(/^'=Phone Only,,9000000001,customer,no,/);
    expect(lines[2]).toMatch(/^Asha Rao,asha@example.com,,customer,yes,\d{4}-\d{2}-\d{2},,2,2499\.00,\d{4}-\d{2}-\d{2}$/);

    const active = await api().get("/api/admin/exports/customers?isActive=false&search=phone").set(bearer(token));
    expect(linesOf(active)).toHaveLength(2);
  });

  it("notes the download in the activity log", async () => {
    const { token } = await createAdmin({ name: "Store Admin" });
    await createUser({ name: "Asha Rao" });
    await api().get("/api/admin/exports/customers?search=asha").set(bearer(token));
    await new Promise((resolve) => setTimeout(resolve, 200));

    const entry = await ActivityLog.findOne({ entityType: "export" }).lean();
    expect(entry).toMatchObject({ action: "export.customers", actorName: "Store Admin", summary: "Downloaded the customers CSV (1 row)", details: { search: "asha" } });

    const filter = await api().get("/api/admin/activity?entityType=export").set(bearer(token));
    expect(filter.status).toBe(200);
    expect(filter.body.data).toHaveLength(1);
  });

  it("validates the filters", async () => {
    const { token } = await createAdmin();
    expect((await api().get("/api/admin/exports/customers?isActive=maybe").set(bearer(token))).status).toBe(400);
    expect((await api().get("/api/admin/exports/customers?role=owner").set(bearer(token))).status).toBe(400);
  });
});

describe("inventory: out of stock filter and CSV", () => {
  it("filters variants with no stock left, in the list and the CSV", async () => {
    const { token } = await createAdmin();
    const { tan, black } = await seedShop();
    await ProductVariant.updateOne({ _id: tan._id }, { stock: 0, compareAtPrice: 129900 });
    await ProductVariant.updateOne({ _id: black._id }, { stock: 3, lowStockThreshold: 5 });

    const list = await api().get("/api/inventory?outOfStock=true").set(bearer(token));
    expect(list.body.data.map((row) => row.sku)).toEqual(["CT-TAN"]);
    expect((await api().get("/api/inventory?lowStock=true").set(bearer(token))).body.data.map((row) => row.sku)).toEqual(["CT-TAN", "CT-BLK"]);

    const all = await api().get("/api/admin/exports/inventory").set(bearer(token));
    const lines = linesOf(all);
    expect(lines[0]).toBe("SKU,Product,Colour,Size or lug width,Stock,Low-stock alert at,Stock state,Price (INR),Was price (INR),Active");
    expect(lines[1]).toBe("CT-TAN,Classic Tan,,20mm,0,5,out of stock,999.00,1299.00,yes");
    expect(lines[2]).toBe("CT-BLK,Classic Tan,,20mm,3,5,low,1499.00,,yes");

    const out = await api().get("/api/admin/exports/inventory?outOfStock=true").set(bearer(token));
    expect(linesOf(out)).toHaveLength(2);
    expect(out.headers["content-disposition"]).toMatch(/inventory-\d{4}-\d{2}-\d{2}\.csv/);
  });
});

describe("GET /api/admin/exports/subscribers", () => {
  it("lists subscribers, optionally by status, without their unsubscribe tokens", async () => {
    const { token } = await createAdmin();
    await Subscriber.create([
      { email: "reader@example.com", source: "footer", subscribedAt: new Date("2026-10-01T10:00:00Z") },
      { email: "gone@example.com", status: "unsubscribed", subscribedAt: new Date("2026-09-01T10:00:00Z"), unsubscribedAt: new Date("2026-09-20T10:00:00Z") },
    ]);

    const res = await api().get("/api/admin/exports/subscribers").set(bearer(token));
    expect(linesOf(res)).toEqual([
      "Email,Status,Signed up from,Subscribed (IST),Unsubscribed (IST)",
      "reader@example.com,subscribed,footer,2026-10-01,",
      "gone@example.com,unsubscribed,homepage,2026-09-01,2026-09-20",
    ]);
    expect(res.text).not.toMatch(/[a-f0-9]{48}/);

    const subscribed = await api().get("/api/admin/exports/subscribers?status=subscribed").set(bearer(token));
    expect(linesOf(subscribed)).toHaveLength(2);
  });
});

describe("GET /api/admin/exports/promotion-usage", () => {
  it("gives one row per promotion an order used in the period", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser({ name: "Asha Rao" });
    const second = new mongoose.Types.ObjectId();
    const gift = new mongoose.Types.ObjectId();
    await order({
      orderNumber: "WS-261005-0001",
      userId: user._id,
      createdAt: new Date("2026-10-05T06:00:00Z"),
      subtotal: 300000,
      total: 270000,
      items: [
        { productName: "Heritage Leather", quantity: 2 },
        { productName: "Strap Tool", quantity: 1, isGift: true },
      ],
      promotions: [
        { promotionId: second, title: "Second strap 20% off", type: "second_item_discount", discount: 30000 },
        { promotionId: gift, title: "Free strap tool", type: "free_gift", discount: 0 },
      ],
    });
    await order({ orderNumber: "WS-261006-0001", createdAt: new Date("2026-10-06T06:00:00Z") });
    await order({ orderNumber: "WS-260801-0001", createdAt: new Date("2026-08-01T06:00:00Z"), promotions: [{ promotionId: second, title: "Second strap 20% off", type: "second_item_discount", discount: 1000 }] });

    const res = await api().get("/api/admin/exports/promotion-usage?from=2026-10-01&to=2026-10-09").set(bearer(token));
    expect(res.headers["content-disposition"]).toBe('attachment; filename="promotion-usage-2026-10-01-to-2026-10-09.csv"');
    expect(linesOf(res)).toEqual([
      "Date (IST),Order number,Order status,Promotion,Type,Promotion discount (INR),Free gift,Order subtotal (INR),Order total (INR),Customer",
      "2026-10-05,WS-261005-0001,delivered,Second strap 20% off,second_item_discount,300.00,,3000.00,2700.00,Asha Rao",
      "2026-10-05,WS-261005-0001,delivered,Free strap tool,free_gift,0.00,Strap Tool,3000.00,2700.00,Asha Rao",
    ]);

    const one = await api().get(`/api/admin/exports/promotion-usage?from=2026-10-01&to=2026-10-09&promotionId=${gift}`).set(bearer(token));
    expect(linesOf(one)).toHaveLength(2);
    expect((await api().get("/api/admin/exports/promotion-usage?from=2026-10-09&to=2026-10-01").set(bearer(token))).status).toBe(400);
  });
});
