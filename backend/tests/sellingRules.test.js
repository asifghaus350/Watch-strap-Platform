const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop, shopper } = require("./shopFixtures");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchMaker = require("../src/models/WatchMaker");
const Reservation = require("../src/models/Reservation");
const Order = require("../src/models/Order");
const Invoice = require("../src/models/Invoice");
const Promotion = require("../src/models/Promotion");
const Coupon = require("../src/models/Coupon");
const Counter = require("../src/models/Counter");
const Cart = require("../src/models/Cart");
const { outbox: emails } = require("../src/modules/email/mailer");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const { buildInvoice, financialYear, share, taxLine } = require("../src/modules/orders/invoice.service");
const storeDefaults = require("../src/config/storeDefaults");

beforeAll(db.connect);
afterEach(async () => {
  await settleOrderUpdates();
  await db.clear();
});
afterAll(db.disconnect);
beforeEach(() => {
  emails.length = 0;
});

const GUEST_ADDRESS = { fullName: "Meera Iyer", phone: "+91 98450 12345", addressLine1: "4 Lake View Road", city: "Chennai", state: "Tamil Nadu", postalCode: "600 017" };

let counter = 0;
/** A watch with one variant; vintage pieces have stock 1. */
const addWatch = async ({ condition = "new", price = 549500, stock = 3, name } = {}) => {
  counter += 1;
  const maker = (await WatchMaker.findOne({ slug: "titan" })) || (await WatchMaker.create({ name: "Titan", slug: "titan", isAuthorised: true }));
  const product = await Product.create({
    kind: "watch",
    condition,
    name: name || `Watch ${counter}`,
    slug: `watch-${counter}`,
    description: "A watch",
    images: ["https://example.com/w.png"],
    categoryIds: [],
    watch: { makerId: maker._id, gender: "men", movement: "quartz", caseSizeMm: 40, strapMaterial: "metal", vintage: condition === "vintage" ? { grade: "good" } : null },
  });
  const variant = await ProductVariant.create({ productId: product._id, productKind: "watch", sku: `W-${counter}`, dialColour: "blue", price, stock, lowStockThreshold: condition === "vintage" ? 0 : 2 });
  return { product, variant };
};

const saveSettings = async (body) => {
  const { token } = await createAdmin();
  return api().put("/api/settings").set(bearer(token)).send(body);
};

describe("cash on delivery limit (M11 Part 4)", () => {
  it("refuses COD above the limit and takes the order paid online", async () => {
    const { variant } = await addWatch({ price: 1600000 });
    const buyer = await shopper([[variant, 1]]);

    const cod = await buyer.placeOrder({ paymentMethod: "cod" });
    expect(cod.status).toBe(400);
    expect(cod.body.message).toBe("Cash on delivery is available on orders up to ₹15,000. Please pay online.");
    expect(await Order.countDocuments()).toBe(0);
    expect((await ProductVariant.findById(variant._id)).stock).toBe(3);

    const online = await buyer.placeOrder({ paymentMethod: "mock" });
    expect(online.status).toBe(201);
  });

  it("allows COD up to the limit, follows the setting, and applies to guests too", async () => {
    const { tan } = await seedShop();
    expect((await (await shopper([[tan, 1]])).placeOrder({ paymentMethod: "cod" })).status).toBe(201);

    await saveSettings({ codLimit: 0 });
    const off = await (await shopper([[tan, 1]])).placeOrder({ paymentMethod: "cod" });
    expect(off.status).toBe(400);
    expect(off.body.message).toBe("Cash on delivery is not available right now. Please pay online.");

    await saveSettings({ codLimit: 50000 });
    const guest = await api()
      .post("/api/orders/guest")
      .send({ items: [{ variantId: tan._id, quantity: 1 }], email: "meera@example.com", paymentMethod: "cod", ...GUEST_ADDRESS });
    expect(guest.status).toBe(400);
    expect(guest.body.message).toMatch(/up to ₹500/);
    expect((await api().get("/api/settings")).body.data).toMatchObject({ codLimit: 50000, vintageHoldMinutes: 15, returnHoursVintage: 48, hsnWatch: "9102" });
  });
});

describe("vintage hold at checkout (M11 Part 4)", () => {
  it("holds a vintage piece for the first shopper; a second one cannot buy it until it is released", async () => {
    const { product, variant } = await addWatch({ condition: "vintage", price: 650000, stock: 1, name: "1970s HMT Janata" });
    const asha = await shopper([[variant, 1]]);

    const held = await api().post("/api/orders/hold").set(bearer(asha.token)).send({});
    expect(held.status).toBe(200);
    expect(held.body.data).toMatchObject({ minutes: 15, holds: [{ variantId: String(variant._id), productName: "1970s HMT Janata" }], reserved: [] });
    const expiresAt = new Date(held.body.data.holds[0].expiresAt).getTime();
    expect(expiresAt - Date.now()).toBeGreaterThan(14 * 60 * 1000);

    // Shown as reserved to everyone else.
    const listing = await api().get("/api/reborn/watches?condition=vintage");
    expect(listing.body.data[0]).toMatchObject({ reserved: true, badge: { type: "reserved", label: "Reserved" } });
    expect((await api().get(`/api/reborn/watches/${product.slug}`)).body.data.reserved).toBe(true);

    // A guest gets "reserved", and cannot place the order.
    const items = [{ variantId: variant._id }];
    const guestHold = await api().post("/api/orders/hold").send({ items, holdKey: "guest-key-123" });
    expect(guestHold.body.data).toMatchObject({ holds: [], reserved: [{ productName: "1970s HMT Janata" }] });
    const guestOrder = await api()
      .post("/api/orders/guest")
      .send({ items: [{ variantId: variant._id, quantity: 1 }], email: "meera@example.com", paymentMethod: "mock", holdKey: "guest-key-123", ...GUEST_ADDRESS });
    expect(guestOrder.status).toBe(409);
    expect(guestOrder.body.message).toMatch(/1970s HMT Janata is reserved/);
    expect((await ProductVariant.findById(variant._id)).stock).toBe(1);

    // Asha buys it; the hold ends with the order.
    expect((await asha.placeOrder()).status).toBe(201);
    expect(await Reservation.countDocuments()).toBe(0);
  });

  it("lets the piece go when the shopper leaves checkout or the time runs out", async () => {
    const { variant } = await addWatch({ condition: "vintage", stock: 1 });
    const items = [{ variantId: variant._id }];
    await api().post("/api/orders/hold").send({ items, holdKey: "first-browser" });

    await api().delete("/api/orders/hold").send({ holdKey: "first-browser" });
    expect((await api().post("/api/orders/hold").send({ items, holdKey: "second-browser" })).body.data.holds).toHaveLength(1);

    // An expired hold blocks nobody, even before MongoDB deletes it.
    await Reservation.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await api().post("/api/orders/hold").send({ items, holdKey: "third-browser" })).body.data.holds).toHaveLength(1);
    // New watches and straps are never held.
    const { variant: fresh } = await addWatch();
    expect((await api().post("/api/orders/hold").send({ items: [{ variantId: fresh._id }], holdKey: "third-browser" })).body.data.holds).toEqual([]);
    expect((await api().post("/api/orders/hold").send({ items })).status).toBe(400);
  });
});

/** An order with a new watch (2 units) and a strap, placed and confirmed. */
const watchOrder = async ({ status = "confirmed", state } = {}) => {
  const { tan } = await seedShop();
  const { variant } = await addWatch({ price: 549500, stock: 5, name: "Titan Neo" });
  const buyer = await shopper([
    [variant, 2],
    [tan, 1],
  ]);
  const placed = await buyer.placeOrder({ paymentMethod: "cod" });
  const staff = await createUser({ role: "operations" });
  if (state) await Order.updateOne({ _id: placed.body.data._id }, { $set: { "shippingAddress.state": state } });
  if (status !== "pending") await api().patch(`/api/orders/${placed.body.data._id}/status`).set(bearer(staff.token)).send({ status });
  return { order: placed.body.data, buyer, staff };
};

describe("serial numbers (M11 Part 4)", () => {
  it("needs one serial number per watch before the order ships", async () => {
    const { order, staff } = await watchOrder();
    expect(order.items.find((item) => item.kind === "watch")).toMatchObject({ condition: "new", quantity: 2 });
    const send = (body) => api().patch(`/api/orders/${order._id}/serials`).set(bearer(staff.token)).send(body);

    const ship = await api().patch(`/api/orders/${order._id}/status`).set(bearer(staff.token)).send({ status: "shipped" });
    expect(ship.status).toBe(400);
    expect(ship.body.message).toBe("Add the serial number of each watch before shipping: Titan Neo");

    const watchIndex = order.items.findIndex((item) => item.kind === "watch");
    const strapIndex = order.items.findIndex((item) => item.kind === "strap");
    expect((await send({ items: [{ index: watchIndex, serialNumbers: ["SN-1"] }] })).body.message).toBe("Titan Neo: enter 2 serial numbers");
    expect((await send({ items: [{ index: watchIndex, serialNumbers: ["SN-1", "sn-1"] }] })).body.message).toBe("Each watch needs its own serial number");
    expect((await send({ items: [{ index: strapIndex, serialNumbers: ["X123"] }] })).body.message).toBe(`Line ${strapIndex + 1} is not a watch`);
    expect((await send({ items: [{ index: watchIndex, serialNumbers: ["bad serial!", "SN-2"] }] })).status).toBe(400);

    const saved = await send({ items: [{ index: watchIndex, serialNumbers: ["tn-0001", "TN-0002"] }] });
    expect(saved.status).toBe(200);
    expect(saved.body.data.items[watchIndex].serialNumbers).toEqual(["TN-0001", "TN-0002"]);
    expect(saved.body.data.missingSerials).toBe(0);
    await api().patch(`/api/orders/${order._id}/status`).set(bearer(staff.token)).send({ status: "processing" });
    expect((await api().patch(`/api/orders/${order._id}/status`).set(bearer(staff.token)).send({ status: "shipped" })).status).toBe(200);

    // The customer cannot set them.
    const support = await createUser({ role: "support" });
    expect((await api().patch(`/api/orders/${order._id}/serials`).set(bearer(support.token)).send({ items: [{ index: watchIndex, serialNumbers: ["A123", "B123"] }] })).status).toBe(403);
  });
});

describe("GST invoice (M11 Part 4)", () => {
  it("works the tax back from GST-inclusive prices and shares discounts over the lines", () => {
    expect(taxLine(118000, 18, true)).toEqual({ taxable: 100000, cgst: 9000, sgst: 9000, igst: 0 });
    expect(taxLine(118000, 18, false)).toEqual({ taxable: 100000, cgst: 0, sgst: 0, igst: 18000 });
    expect(share(1000, [300, 700])).toEqual([300, 700]);
    expect(share(100, [1, 1, 1])).toEqual([33, 33, 34]);
    expect(financialYear(new Date("2026-04-01T00:00:00+05:30"))).toBe("26-27");
    expect(financialYear(new Date("2027-03-31T23:00:00+05:30"))).toBe("26-27");
    expect(financialYear(new Date("2026-03-31T23:00:00+05:30"))).toBe("25-26");

    const invoice = buildInvoice(
      {
        items: [
          { productName: "Titan Neo", variantName: "Blue dial", sku: "W-1", kind: "watch", quantity: 1, lineTotal: 549500, serialNumbers: ["TN-1"] },
          { productName: "Classic Tan", sku: "CT", kind: "strap", quantity: 1, lineTotal: 99900 },
          { productName: "Gift", sku: "G", kind: "strap", quantity: 1, lineTotal: 0, isGift: true },
        ],
        // ₹100 off from a watches-only offer, ₹50 from a straps-only coupon.
        promotions: [{ promotionId: "p1", type: "second_item_discount", discount: 10000 }],
        promotionDiscount: 10000,
        discount: 5000,
        shippingFee: 9900,
        total: 549500 + 99900 - 15000 + 9900,
        shippingAddress: { fullName: "Asha", state: "Karnataka", addressLine1: "1 MG Road", city: "Bengaluru", postalCode: "560001" },
      },
      { ...storeDefaults, gstRateWatch: 18, gstRateStrap: 12 },
      { p1: "watches", coupon: "straps" }
    );
    expect(invoice.intraState).toBe(true);
    expect(invoice.lines.map((line) => [line.description, line.hsn, line.rate, line.gross])).toEqual([
      ["Titan Neo · Blue dial", "9102", 18, 549500 - 10000],
      ["Classic Tan", "9113", 12, 99900 - 5000],
      ["Gift (free gift)", "9113", 0, 0],
      ["Delivery", "996812", 18, 9900],
    ]);
    expect(invoice.totals.total).toBe(549500 + 99900 - 15000 + 9900);
    for (const line of invoice.lines) expect(line.taxable + line.cgst + line.sgst + line.igst).toBe(line.gross);
  });

  it("issues one numbered invoice PDF once the order is confirmed, to its owner and staff only", async () => {
    const { order, buyer, staff } = await watchOrder({ status: "pending", state: "Tamil Nadu" });
    expect(order.invoice).toEqual({ number: null, issuedAt: null, ready: false });
    const early = await api().get(`/api/orders/${order._id}/invoice`).set(bearer(buyer.token));
    expect(early.status).toBe(400);
    expect(early.body.message).toBe("The invoice is ready once your order is confirmed");

    await api().patch(`/api/orders/${order._id}/status`).set(bearer(staff.token)).send({ status: "confirmed" });
    // A watch order's invoice prints its serial numbers, so it waits for them.
    const watchIndex = order.items.findIndex((item) => item.kind === "watch");
    const noSerials = await api().get(`/api/orders/${order._id}/invoice`).set(bearer(buyer.token));
    expect(noSerials.body.message).toBe("The invoice is ready once the order is packed with its watch serial numbers");
    expect((await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data.invoice.ready).toBe(false);
    await api().patch(`/api/orders/${order._id}/serials`).set(bearer(staff.token)).send({ items: [{ index: watchIndex, serialNumbers: ["TN-0001", "TN-0002"] }] });
    const pdf = await api().get(`/api/orders/${order._id}/invoice`).set(bearer(buyer.token)).buffer(true).parse((res, done) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    const fy = financialYear();
    expect(pdf.headers["content-disposition"]).toBe(`attachment; filename="WSC-${fy}-00001.pdf"`);

    const invoice = await Invoice.findOne({ orderId: order._id }).lean();
    // Chennai from a Karnataka seller: IGST.
    expect(invoice).toMatchObject({ number: `WSC/${fy}/00001`, intraState: false, buyer: { state: "Tamil Nadu" } });
    expect(invoice.totals.total).toBe(order.total);
    expect(invoice.totals.cgst).toBe(0);

    // Again: the same invoice; staff too; nobody else.
    expect((await api().get(`/api/orders/${order._id}/invoice`).set(bearer(staff.token))).status).toBe(200);
    expect(await Invoice.countDocuments()).toBe(1);
    const stranger = await createUser();
    expect((await api().get(`/api/orders/${order._id}/invoice`).set(bearer(stranger.token))).status).toBe(404);
    expect((await api().get(`/api/orders/${order._id}`).set(bearer(buyer.token))).body.data.invoice).toMatchObject({ number: `WSC/${fy}/00001`, ready: true });

    // Serial numbers are fixed once the invoice is out.
    const late = await api().patch(`/api/orders/${order._id}/serials`).set(bearer(staff.token)).send({ items: [{ index: watchIndex, serialNumbers: ["A123", "B123"] }] });
    expect(late.body.message).toBe("The invoice is already issued with these serial numbers");
  });
});

describe("offers and coupons for straps, watches or both (M11 Part 4)", () => {
  it("keeps strap offers off watches and applies watch offers to watches only", async () => {
    const { variant } = await addWatch({ price: 500000, stock: 5 });
    const buyer = await shopper([[variant, 2]]);
    const quote = () => api().post("/api/orders/quote").set(bearer(buyer.token)).send({});

    // An old offer without appliesTo counts as straps.
    await Promotion.collection.insertOne({ name: "Old pair", title: "Second strap half price", type: "second_item_discount", percentOff: 50, isActive: true, priority: 10, minSubtotal: 0, usedCount: 0, startAt: null, endAt: null, scope: { categoryIds: [], collectionIds: [], productIds: [] } });
    expect((await quote()).body.data.summary.promotionDiscount).toBe(0);

    await Promotion.create({ name: "Watch pair", title: "Second watch 10% off", type: "second_item_discount", percentOff: 10, appliesTo: "watches" });
    expect((await quote()).body.data.summary.promotionDiscount).toBe(50000);

    await Coupon.create({ code: "STRAP10", discountType: "percentage", discountValue: 10 });
    const strapCoupon = await api().post("/api/orders/quote").set(bearer(buyer.token)).send({ couponCode: "STRAP10" });
    expect(strapCoupon.status).toBe(400);
    expect(strapCoupon.body.message).toBe("This coupon is for straps only");

    await Coupon.create({ code: "ALL5", discountType: "percentage", discountValue: 5, appliesTo: "both" });
    const both = await api().post("/api/orders/quote").set(bearer(buyer.token)).send({ couponCode: "ALL5" });
    expect(both.body.data.summary).toMatchObject({ discount: 47500, coupon: { code: "ALL5", appliesTo: "both" } });
  });

  it("saves appliesTo from the admin", async () => {
    const { token } = await createAdmin();
    const created = await api().post("/api/promotions").set(bearer(token)).send({ name: "Watches week", title: "Free delivery on watches", type: "free_shipping", appliesTo: "watches" });
    expect(created.body.data.appliesTo).toBe("watches");
    expect((await api().post("/api/promotions").set(bearer(token)).send({ name: "Bad", title: "Bad", type: "free_shipping", appliesTo: "everything" })).status).toBe(400);
    const coupon = await api().post("/api/coupons").set(bearer(token)).send({ code: "WATCH500", discountType: "fixed", discountValue: 50000, appliesTo: "watches" });
    expect(coupon.body.data.appliesTo).toBe("watches");
  });
});

describe("watch orders elsewhere (M11 Part 4)", () => {
  it("mentions the warranty and the invoice in the order email", async () => {
    await watchOrder({ status: "pending" });
    await settleOrderUpdates();
    const placed = emails.find((email) => /is placed/.test(email.subject));
    expect(placed.text).toMatch(/your new watch carries the official brand warranty/);
    expect(placed.text).toMatch(/GST invoice/);
  });

  it("does not list a sold vintage piece as low on stock", async () => {
    const { variant } = await addWatch({ condition: "vintage", stock: 0 });
    const { variant: fewLeft } = await addWatch({ stock: 1 });
    const { token } = await createAdmin();
    const low = await api().get("/api/inventory?lowStock=true").set(bearer(token));
    const skus = low.body.data.map((row) => row.sku);
    expect(skus).toContain(fewLeft.sku);
    expect(skus).not.toContain(variant.sku);
  });
});

describe("review fixes (M11 Part 5)", () => {
  it("never lets a vintage piece be in stock twice, by hand or by a return", async () => {
    const { variant } = await addWatch({ condition: "vintage", stock: 1 });
    const { token } = await createAdmin();
    const adjust = (change) => api().post("/api/inventory/adjust").set(bearer(token)).send({ variantId: variant._id, change, reason: "Count" });
    const twice = await adjust(1);
    expect(twice.status).toBe(400);
    expect(twice.body.message).toBe("A vintage watch is a single piece: stock can only be 0 or 1");
    expect((await adjust(-1)).status).toBe(201);
    expect((await adjust(1)).status).toBe(201);
    expect((await ProductVariant.findById(variant._id)).stock).toBe(1);
  });

  it("holds only what a signed-in shopper has in the cart, at most three pieces, and not for ever", async () => {
    const pieces = [];
    for (let index = 0; index < 4; index += 1) pieces.push((await addWatch({ condition: "vintage", stock: 1 })).variant);
    const asha = await shopper([[pieces[0], 1]]);
    const held = await api().post("/api/orders/hold").set(bearer(asha.token)).send({ items: pieces.map((piece) => ({ variantId: piece._id })) });
    expect(held.body.data.holds.map((hold) => hold.variantId)).toEqual([String(pieces[0]._id)]);

    const guest = await api().post("/api/orders/hold").send({ items: pieces.slice(1).map((piece) => ({ variantId: piece._id })), holdKey: "guest-many" });
    expect(guest.body.data.holds).toHaveLength(3);
    // Asking again with only one piece lets the others go.
    await api().post("/api/orders/hold").send({ items: [{ variantId: pieces[1]._id }], holdKey: "guest-many" });
    expect(await Reservation.countDocuments({ holder: "guest:guest-many" })).toBe(1);

    // A hold that started 30 minutes ago (twice 15) is not renewed.
    await Reservation.updateOne({ holder: "guest:guest-many" }, { $set: { heldSince: new Date(Date.now() - 30 * 60 * 1000), expiresAt: new Date(Date.now() + 60 * 1000) } });
    const late = await api().post("/api/orders/hold").send({ items: [{ variantId: pieces[1]._id }], holdKey: "guest-many" });
    expect(late.body.data.holds).toEqual([]);
    expect(late.body.data.reserved).toHaveLength(1);
  });

  it("issues one invoice number even when two downloads arrive together", async () => {
    const { tan } = await seedShop();
    const buyer = await shopper([[tan, 1]]);
    const placed = (await buyer.placeOrder()).body.data;
    const staff = await createUser({ role: "operations" });
    await api().patch(`/api/orders/${placed._id}/status`).set(bearer(staff.token)).send({ status: "confirmed" });
    const [first, second] = await Promise.all([
      api().get(`/api/orders/${placed._id}/invoice`).set(bearer(buyer.token)),
      api().get(`/api/orders/${placed._id}/invoice`).set(bearer(staff.token)),
    ]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(first.headers["content-disposition"]).toBe(second.headers["content-disposition"]);
    expect((await Counter.findById(`invoice-${financialYear()}`).lean()).seq).toBe(1);
  });

  it("keeps the courier from shipping a watch order without serial numbers", async () => {
    process.env.SHIPROCKET_WEBHOOK_TOKEN = "hook-token";
    try {
      const { order, staff } = await watchOrder({ status: "confirmed" });
      await api().patch(`/api/orders/${order._id}/shipment`).set(bearer(staff.token)).send({ courier: "Delhivery", awb: "AWB-SERIAL-1" });
      const hook = await api().post("/api/shipping/courier-updates").set("x-api-key", "hook-token").send({ awb: "AWB-SERIAL-1", current_status: "PICKED UP" });
      expect(hook.status).toBe(200);
      const saved = await Order.findById(order._id).lean();
      expect(saved.orderStatus).toBe("confirmed");
      expect(saved.shipment.lastStatus).toBe("PICKED UP");
    } finally {
      delete process.env.SHIPROCKET_WEBHOOK_TOKEN;
    }
  });

  it("does not call a vintage piece taken off sale by hand Sold", async () => {
    const { variant } = await addWatch({ condition: "vintage", stock: 1, name: "Repair Piece" });
    const { token } = await createAdmin();
    await api().post("/api/inventory/adjust").set(bearer(token)).send({ variantId: variant._id, change: -1, reason: "Sent for repair" });
    const listing = await api().get("/api/reborn/watches?condition=vintage");
    expect(listing.body.data.map((watch) => watch.name)).not.toContain("Repair Piece");
  });
});
