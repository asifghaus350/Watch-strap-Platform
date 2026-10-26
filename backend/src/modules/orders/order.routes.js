const express = require("express");
const { packingSlipPdf } = require("./packingSlip.service");
const { customerRoutes: customerReturnRoutes } = require("../returns/return.routes");
const { body, header, param, query } = require("express-validator");

const checkoutService = require("./checkout.service");
const orderService = require("./order.service");
const validate = require("../../middleware/validate");
const { allow, authenticate, optionalAuth } = require("../../middleware/auth");
const holdService = require("./hold.service");
const Cart = require("../../models/Cart");
const Order = require("../../models/Order");
const cartService = require("../cart/cart.service");
const AppError = require("../../errors/AppError");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");
const { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_METHODS, ORDER_UPDATE_EVENTS, NOTIFICATION_CHANNELS } = require("../../constants/enums");
const { isValidDay } = require("../../utils/indiaTime");
const { addressRules } = require("../addresses/address.validator");
const { guestItemsRules } = require("../cart/cart.validator");
const { orderLookupLimiter, limiter } = require("../../middleware/rateLimit");

// Vintage holds: enough for a real checkout, not for keeping pieces reserved (M11).
const holdLimiter = limiter({ name: "hold", limit: 30, message: "Too many checkout holds. Please wait a few minutes." });

const idempotencyRule = header("idempotency-key")
  .optional()
  .matches(/^[A-Za-z0-9_-]{8,100}$/)
  .withMessage("Idempotency-Key must be 8–100 letters, numbers, hyphens or underscores");

const paymentMethodRule = body("paymentMethod")
  .isIn(PAYMENT_METHODS)
  .withMessage(`paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}`);

const emailRule = (optional) =>
  (optional ? body("email").optional({ values: "falsy" }) : body("email"))
    .isString()
    .withMessage("Enter your email address")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address")
    .isLength({ max: 254 })
    .withMessage("Enter a valid email address");

const placeOrderRules = [
  idempotencyRule,
  body("addressId").isMongoId().withMessage("Choose a delivery address"),
  paymentMethodRule,
  body("couponCode")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Coupon code must be a string")
    .trim()
    .isLength({ max: 30 })
    .withMessage("This coupon code is not valid"),
  body("whatsappUpdates").optional().isBoolean({ strict: true }).withMessage("whatsappUpdates must be true or false"),
  body("notes")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("notes must be a string")
    .trim()
    .isLength({ max: 300 })
    .withMessage("Delivery notes cannot exceed 300 characters"),
];

const quoteRules = [
  body("couponCode").optional({ values: "falsy" }).isString().trim().isLength({ max: 30 }),
];

// Guest checkout (D44): the browser cart, an email and the address fields.
const guestItems = [
  body("items").isArray({ min: 1 }).withMessage("Your cart is empty"),
  ...guestItemsRules,
];
const guestQuoteRules = [...guestItems, ...quoteRules, emailRule(true)];
// A guest browser's random key for vintage holds (M11 Part 4).
const holdKeyRule = body("holdKey")
  .optional({ values: "falsy" })
  .isString()
  .bail()
  .matches(/^[A-Za-z0-9-]{8,64}$/)
  .withMessage("Invalid hold key");

const guestOrderRules = [
  idempotencyRule,
  holdKeyRule,
  ...guestItems,
  emailRule(false),
  ...addressRules(false).slice(0, -2), // without country and isDefault
  ...placeOrderRules.slice(3), // coupon, WhatsApp, notes
  paymentMethodRule,
];

const trackRules = [
  body("orderNumber")
    .isString()
    .withMessage("Enter your order number")
    .bail()
    .trim()
    .matches(/^WS-\d{6}-\d{4,}$/i)
    .withMessage("Order numbers look like WS-261015-0042"),
  body("contact")
    .isString()
    .withMessage("Enter the email or mobile number used for the order")
    .bail()
    .trim()
    .isLength({ min: 5, max: 254 })
    .withMessage("Enter the email or mobile number used for the order"),
];

const listRules = [
  query("status").optional().isIn(ORDER_STATUSES).withMessage("Unknown order status"),
  query("paymentStatus").optional().isIn(PAYMENT_STATUSES).withMessage("Unknown payment status"),
  query("paymentMethod").optional().isIn(PAYMENT_METHODS).withMessage("Unknown payment method"),
  query("search").optional().isString().isLength({ max: 100 }),
  query(["from", "to"])
    .optional()
    .custom(isValidDay)
    .withMessage("Dates must look like 2026-09-30"),
  query("sort").optional().isIn(["newest", "oldest", "total_desc", "total_asc"]).withMessage("Unknown sort"),
  query("userId").optional().isMongoId().withMessage("Invalid userId"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

// The courier and tracking number (D43); every field may be left empty.
const shipmentRules = (prefix) => [
  body(`${prefix}courier`).optional({ values: "null" }).isString().withMessage("Courier must be text").bail().trim().isLength({ max: 80 }).withMessage("Courier can be up to 80 characters"),
  body(`${prefix}awb`)
    .optional({ values: "null" })
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^[A-Za-z0-9-]{4,40}$/.test(value))
    .withMessage("Tracking numbers are 4 to 40 letters, digits or hyphens"),
  body(`${prefix}trackingUrl`)
    .optional({ values: "null" })
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^https?:\/\/\S{3,290}$/i.test(value))
    .withMessage("The tracking link must start with https://"),
];

const statusRules = [
  idParam(),
  body("status").isIn(ORDER_STATUSES).withMessage(`status must be one of: ${ORDER_STATUSES.join(", ")}`),
  body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 300 }),
  body("shipment").optional().isObject().withMessage("shipment must be an object"),
  ...shipmentRules("shipment."),
];

const cancelRules = [
  idParam(),
  body("reason").optional({ values: "falsy" }).isString().trim().isLength({ max: 200 }),
];

const readQueryString = (req, key) =>
  typeof req.query[key] === "string" && req.query[key].trim() ? req.query[key].trim() : undefined;

const router = express.Router();

// POST /api/orders/guest/quote — { items, couponCode?, email? }: a guest's cart priced for checkout
router.post("/guest/quote", validate(guestQuoteRules), async (req, res) => {
  const data = await checkoutService.guestQuote(req.body);
  sendSuccess(res, { message: "Checkout priced", data });
});

// POST /api/orders/guest — { items, email, fullName, phone, addressLine1, addressLine2?, city,
// state, postalCode, paymentMethod, couponCode?, notes?, whatsappUpdates? } → { order, guestToken }
// Header Idempotency-Key, as for POST /api/orders.
router.post("/guest", orderLookupLimiter, validate(guestOrderRules), async (req, res) => {
  const { order, created, guestToken } = await checkoutService.placeGuestOrder(req.body, req.get("Idempotency-Key"));
  const data = await orderService.getOrder(order._id, { userId: String(order.userId), role: "customer" });
  sendSuccess(res, {
    status: created ? 201 : 200,
    message: created ? `Order ${order.orderNumber} placed` : `Order ${order.orderNumber} was already placed`,
    data: { order: data, guestToken },
  });
});

// POST /api/orders/hold — { items?: [{ variantId }], holdKey? }: holds the vintage pieces being
// checked out (M11 Part 4). Signed in: the cart's pieces (or the items sent); a guest sends
// its items and holdKey. → { minutes, holds, reserved }
router.post(
  "/hold",
  holdLimiter,
  optionalAuth,
  validate([body("items").optional().isArray({ max: 50 }), body("items.*.variantId").isMongoId().withMessage("Invalid variant"), holdKeyRule]),
  async (req, res) => {
    const holder = holdService.holderFor({ userId: req.user?.userId, holdKey: req.body.holdKey });
    if (!holder) throw new AppError("Sign in or send a hold key", 400);
    let variantIds = (req.body.items || []).map((item) => String(item.variantId));
    if (req.user) {
      // An account holds only what is in its cart.
      const cart = await Cart.findOne({ userId: req.user.userId }).select("items.variantId").lean();
      const inCart = (cart?.items || []).map((item) => String(item.variantId));
      variantIds = req.body.items ? variantIds.filter((id) => inCart.includes(id)) : inCart;
    }
    const data = await holdService.holdForCheckout(holder, variantIds);
    sendSuccess(res, { message: data.holds.length ? `Held for ${data.minutes} minutes` : "Nothing to hold", data });
  }
);

// DELETE /api/orders/hold — { holdKey? }: leaving checkout ends this shopper's holds
router.delete("/hold", holdLimiter, optionalAuth, validate([holdKeyRule]), async (req, res) => {
  const holder = holdService.holderFor({ userId: req.user?.userId, holdKey: req.body?.holdKey || req.query.holdKey });
  if (holder) await holdService.releaseHolds(holder);
  sendSuccess(res, { message: "Holds released", data: null });
});

// POST /api/orders/track — { orderNumber, contact }: an order's progress without signing in
router.post("/track", orderLookupLimiter, validate(trackRules), async (req, res) => {
  const data = await orderService.trackOrder(req.body);
  sendSuccess(res, { message: "Order found", data });
});

router.use(authenticate);

// POST /api/orders/quote — { couponCode? } → the cart priced for checkout
router.post("/quote", validate(quoteRules), async (req, res) => {
  const data = await checkoutService.quote(req.user.userId, { couponCode: req.body.couponCode });
  sendSuccess(res, { message: "Checkout priced", data });
});

// POST /api/orders — { addressId, paymentMethod, couponCode?, notes? }
// Header Idempotency-Key: a retry with the same key returns the same order.
router.post("/", validate(placeOrderRules), async (req, res) => {
  const { order, created } = await checkoutService.placeOrder(
    req.user.userId,
    req.body,
    req.get("Idempotency-Key")
  );
  const data = await orderService.getOrder(order._id, req.user);
  sendSuccess(res, {
    status: created ? 201 : 200,
    message: created ? `Order ${order.orderNumber} placed` : `Order ${order.orderNumber} was already placed`,
    data,
  });
});

// GET /api/orders — own orders; admins see all
// (?status=&paymentStatus=&paymentMethod=&search=&from=&to=&sort=) with meta.statusCounts
router.get("/", validate(listRules), async (req, res) => {
  const { items, meta } = await orderService.listOrders(req.user, {
    status: readQueryString(req, "status"),
    paymentStatus: readQueryString(req, "paymentStatus"),
    paymentMethod: readQueryString(req, "paymentMethod"),
    search: readQueryString(req, "search"),
    from: readQueryString(req, "from"),
    to: readQueryString(req, "to"),
    sort: readQueryString(req, "sort"),
    userId: readQueryString(req, "userId"),
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 10,
  });
  sendSuccess(res, { message: "Orders retrieved", data: items, meta });
});

// GET /api/orders/:id
router.get("/:id", validate([idParam()]), async (req, res) => {
  const data = await orderService.getOrder(req.params.id, req.user);
  sendSuccess(res, { message: "Order retrieved", data });
});

// PATCH /api/orders/:id/cancel — { reason? }; customers until it is processed
router.patch("/:id/cancel", validate(cancelRules), async (req, res) => {
  const data = await orderService.cancelOrder(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Order ${data.orderNumber} cancelled`, data });
});

// PATCH /api/orders/:id/whatsapp — { enabled } turns this order's WhatsApp updates off (or back on)
router.patch(
  "/:id/whatsapp",
  validate([idParam(), body("enabled").isBoolean({ strict: true }).withMessage("enabled must be true or false")]),
  async (req, res) => {
    const data = await orderService.setWhatsAppUpdates(req.params.id, req.body.enabled, req.user);
    sendSuccess(res, { message: req.body.enabled ? "WhatsApp updates turned on" : "WhatsApp updates turned off", data });
  }
);

// POST /api/orders/:id/whatsapp/:event/resend — staff: send a failed update again
router.post(
  "/:id/whatsapp/:event/resend",
  allow("orders"),
  validate([idParam(), param("event").isIn(ORDER_UPDATE_EVENTS).withMessage("Unknown update")]),
  async (req, res) => {
    const data = await orderService.resendWhatsApp(req.params.id, req.params.event, req.user);
    sendSuccess(res, { message: "Update sent again", data });
  }
);

// PATCH /api/orders/:id/shipment — { courier?, awb?, trackingUrl? }: type in or correct the parcel (D43)
router.patch("/:id/shipment", allow("fulfilment"), validate([idParam(), ...shipmentRules("")]), async (req, res) => {
  const data = await orderService.setShipment(req.params.id, req.body, req.user);
  sendSuccess(res, { message: "Courier details saved", data });
});

// POST /api/orders/:id/shipment/book — book the parcel with Shiprocket (when set up)
router.post("/:id/shipment/book", allow("fulfilment"), validate([idParam()]), async (req, res) => {
  const data = await orderService.bookCourier(req.params.id, req.user);
  sendSuccess(res, { message: `Booked with ${data.shipment.courier || "the courier"}, tracking number ${data.shipment.awb}`, data });
});

// POST /api/orders/:id/updates/:channel/:event/resend — staff: send a failed email, SMS or WhatsApp update again
router.post(
  "/:id/updates/:channel/:event/resend",
  allow("orders"),
  validate([
    idParam(),
    param("channel").isIn(NOTIFICATION_CHANNELS).withMessage("Unknown channel"),
    param("event").isIn(ORDER_UPDATE_EVENTS).withMessage("Unknown update"),
  ]),
  async (req, res) => {
    const data = await orderService.resendWhatsApp(req.params.id, req.params.event, req.user, req.params.channel);
    sendSuccess(res, { message: "Update sent again", data });
  }
);

// PATCH /api/orders/:id/serials — { items: [{ index, serialNumbers: [..] }] }: each watch unit's serial (M11 Part 4)
router.patch(
  "/:id/serials",
  allow("fulfilment"),
  validate([
    idParam(),
    body("items").isArray({ min: 1, max: 50 }).withMessage("Send the serial numbers of the watches"),
    body("items.*.index").isInt({ min: 0, max: 100 }).withMessage("Invalid line").toInt(),
    body("items.*.serialNumbers").isArray({ min: 1, max: 10 }).withMessage("One serial number per watch"),
    body("items.*.serialNumbers.*")
      .isString()
      .bail()
      .trim()
      .matches(/^[A-Za-z0-9/-]{3,40}$/)
      .withMessage("Serial numbers are 3 to 40 letters, digits, - or /"),
  ]),
  async (req, res) => {
    const data = await orderService.setSerials(req.params.id, req.body.items, req.user);
    sendSuccess(res, { message: "Serial numbers saved", data });
  }
);

// GET /api/orders/:id/packing-slip — the packing slip PDF (staff who pack orders)
router.get("/:id/packing-slip", allow("fulfilment"), validate([idParam()]), async (req, res) => {
  const { order, pdf } = await packingSlipPdf(req.params.id);
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="packing-slip-${order.orderNumber}.pdf"`,
    "Cache-Control": "private, no-store",
  });
  res.send(pdf);
});

// GET /api/orders/:id/invoice — the GST invoice PDF (owner, guest link or staff); issued on first request
router.get("/:id/invoice", validate([idParam()]), async (req, res) => {
  const { invoice, pdf } = await orderService.getInvoicePdf(req.params.id, req.user);
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${invoice.number.replace(/\//g, "-")}.pdf"`,
    "Cache-Control": "private, no-store",
  });
  res.send(pdf);
});

// POST /api/orders/:id/buy-again — the order's items back in the cart (E49) → { cart, added, skipped }
router.post("/:id/buy-again", validate([idParam()]), async (req, res) => {
  if (req.user.isGuest) throw new AppError("Sign in or create an account to buy again", 403);
  const order = await Order.findOne({ _id: req.params.id, userId: req.user.userId }).lean();
  if (!order) throw new AppError("Order not found", 404);
  const data = await cartService.buyAgain(req.user.userId, order);
  const count = data.added.reduce((sum, line) => sum + line.quantity, 0);
  sendSuccess(res, { message: count ? `${count} item${count === 1 ? "" : "s"} added to your cart` : "Nothing from this order can be added now", data });
});

// Return requests (customer item 6): POST /:id/returns and PATCH /:id/returns/:returnId/cancel
customerReturnRoutes(router);

// PATCH /api/orders/:id/status — { status, note?, shipment? }: admin and operations; support may only cancel
router.patch("/:id/status", allow("orders"), validate(statusRules), async (req, res) => {
  const data = await orderService.changeStatus(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Order ${data.orderNumber} is now ${data.orderStatus}`, data });
});

module.exports = router;
