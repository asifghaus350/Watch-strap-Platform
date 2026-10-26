const { db, api, bearer, createAdmin } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const ProductVariant = require("../src/models/ProductVariant");
const Product = require("../src/models/Product");
const { outbox: emails } = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { settleStaffAlerts } = require("../src/modules/notifications/staffAlerts.service");
const { settleAlerts } = require("../src/modules/stockAlerts/stockAlerts.service");
const inventoryService = require("../src/modules/inventory/inventory.service");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);
beforeEach(() => {
  emails.length = 0;
});

const settle = async () => {
  await settleOrderUpdates();
  await settleStaffAlerts();
  await settleAlerts();
};
const sentTo = (address, words) => emails.filter((email) => email.to === address && email.subject.includes(words));
const saveSettings = async (body) => {
  const { token } = await createAdmin();
  return api().put("/api/settings").set(bearer(token)).send(body);
};

describe("alerts for the store team", () => {
  it("emails the team once about a new order, to the support email until an alert email is set", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const order = (await buyer.placeOrder()).body.data;
    await settle();

    const [alert] = sentTo("support@watchstrap.local", "New order");
    expect(alert.subject).toBe(`New order ${order.orderNumber} · ₹1,098 · Watch Strap Co.`); // ₹999 + ₹99 delivery
    expect(alert.text).toContain("Asha Rao (Bengaluru, Karnataka)");
    expect(alert.text).toContain("1 × Classic Tan");
    expect(alert.text).toContain("Cash on delivery");
    expect(alert.text).toContain(`/admin/orders/${order._id}`);

    // The same event again (a retry) sends nothing more.
    require("../src/modules/notifications/orderUpdates.service").notifyOrder(order._id, "placed");
    await settle();
    expect(sentTo("support@watchstrap.local", "New order")).toHaveLength(1);

    expect((await saveSettings({ alertEmail: "Orders@Strap.house" })).body.data.alertEmail).toBe("orders@strap.house");
    const second = await shopper([[tan, 1]]);
    await second.placeOrder();
    await settle();
    expect(sentTo("orders@strap.house", "New order")).toHaveLength(1);
  });

  it("keeps the alert email from shoppers: only the owner sees it in the settings", async () => {
    await saveSettings({ alertEmail: "orders@strap.house" });
    expect((await api().get("/api/settings")).body.data).not.toHaveProperty("alertEmail");
    const { token } = await createAdmin({ email: "owner2@strap.house" });
    expect((await api().get("/api/settings").set(bearer(token))).body.data.alertEmail).toBe("orders@strap.house");
  });

  it("can be switched off, and refuses a bad alert email", async () => {
    const { tan } = await seedShop();
    expect((await saveSettings({ alertEmail: "not-an-email" })).status).toBe(400);
    await saveSettings({ alertNewOrders: false, alertLowStock: false });
    const buyer = await shopper([[tan, 3]]);
    await buyer.placeOrder();
    await settle();
    expect(emails.filter((email) => /New order|Low stock|Sold out/.test(email.subject))).toEqual([]);
  });

  it("emails once when stock falls to its low-stock level, and again when it sells out", async () => {
    const { black } = await seedShop();
    await ProductVariant.updateOne({ _id: black._id }, { stock: 8, lowStockThreshold: 5 });

    const move = (change) => inventoryService.adjustStock({ variantId: black._id, change, reason: "Test" });
    await move(-2); // 6: still above the level
    await settle();
    expect(sentTo("support@watchstrap.local", "Low stock")).toEqual([]);

    await move(-1); // 5: reaches it
    await move(-1); // 4: already below, no new alert
    await settle();
    const [low] = sentTo("support@watchstrap.local", "Low stock");
    expect(low.subject).toBe("Low stock: Classic Tan (CT-BLK) · Watch Strap Co.");
    expect(low.text).toContain("5 left (alert level 5)");
    expect(low.text).toContain("/admin/inventory?search=CT-BLK");
    expect(sentTo("support@watchstrap.local", "Low stock")).toHaveLength(1);

    // Restocked above the level, then down to 0 in one go: one alert, "Sold out".
    await move(+10);
    await move(-14);
    await settle();
    expect(sentTo("support@watchstrap.local", "Sold out: Classic Tan (CT-BLK)")).toHaveLength(1);
  });

  it("leaves out a vintage watch being sold (one piece, level 0)", async () => {
    const { black } = await seedShop();
    await Product.updateOne({ _id: black.productId }, { kind: "watch", condition: "vintage" });
    await ProductVariant.updateOne({ _id: black._id }, { stock: 1, lowStockThreshold: 0, productKind: "watch" });
    await inventoryService.adjustStock({ variantId: black._id, change: -1, reason: "Sold by hand" });
    await settle();
    expect(emails.filter((email) => /Low stock|Sold out/.test(email.subject))).toEqual([]);
  });
});
