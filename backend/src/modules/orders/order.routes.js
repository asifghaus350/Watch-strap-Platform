const express = require("express");
const { body, header, param, query } = require("express-validator");

const checkoutService = require("./checkout.service");
const orderService = require("./order.service");
const validate = require("../../middleware/validate");
const { authenticate, authorize } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");
const { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_METHODS, ORDER_UPDATE_EVENTS } = require("../../constants/enums");
const { isValidDay } = require("../../utils/indiaTime");

const placeOrderRules = [
  header("idempotency-key")
    .optional()
    .matches(/^[A-Za-z0-9_-]{8,100}$/)
    .withMessage("Idempotency-Key must be 8–100 letters, numbers, hyphens or underscores"),
  body("addressId").isMongoId().withMessage("Choose a delivery address"),
  body("paymentMethod")
    .isIn(PAYMENT_METHODS)
    .withMessage(`paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}`),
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

const statusRules = [
  idParam(),
  body("status").isIn(ORDER_STATUSES).withMessage(`status must be one of: ${ORDER_STATUSES.join(", ")}`),
  body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 300 }),
];

const cancelRules = [
  idParam(),
  body("reason").optional({ values: "falsy" }).isString().trim().isLength({ max: 200 }),
];

const readQueryString = (req, key) =>
  typeof req.query[key] === "string" && req.query[key].trim() ? req.query[key].trim() : undefined;

const router = express.Router();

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

// POST /api/orders/:id/whatsapp/:event/resend — admin: send a failed update again
router.post(
  "/:id/whatsapp/:event/resend",
  authorize("admin"),
  validate([idParam(), param("event").isIn(ORDER_UPDATE_EVENTS).withMessage("Unknown update")]),
  async (req, res) => {
    const data = await orderService.resendWhatsApp(req.params.id, req.params.event, req.user);
    sendSuccess(res, { message: "Update sent again", data });
  }
);

// PATCH /api/orders/:id/status — { status, note? } (admin)
router.patch("/:id/status", authorize("admin"), validate(statusRules), async (req, res) => {
  const data = await orderService.changeStatus(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Order ${data.orderNumber} is now ${data.orderStatus}`, data });
});

module.exports = router;
