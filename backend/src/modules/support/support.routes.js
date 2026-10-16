const express = require("express");
const { body, param, query } = require("express-validator");

const supportService = require("./support.service");
const validate = require("../../middleware/validate");
const { authenticate, staffOnly, optionalAuth } = require("../../middleware/auth");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");
const { SUPPORT_STATUSES, SUPPORT_TOPICS } = require("../../constants/enums");

const messageRule = () =>
  body("message")
    .exists({ values: "falsy" })
    .withMessage("Write your message")
    .bail()
    .isString()
    .bail()
    .trim()
    .isLength({ min: 10, max: 3000 })
    .withMessage("Write between 10 and 3,000 characters");

const createRules = [
  body("name").optional({ values: "falsy" }).isString().trim().isLength({ min: 2, max: 100 }).withMessage("Name must be between 2 and 100 characters"),
  body("email").optional({ values: "falsy" }).isString().trim().toLowerCase().isEmail().withMessage("Enter a valid email address"),
  body("phone")
    .optional({ values: "falsy" })
    .isString()
    .customSanitizer((value) => value.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .matches(/^[6-9]\d{9}$/)
    .withMessage("Enter a valid 10-digit mobile number"),
  body("topic").optional().isIn(SUPPORT_TOPICS).withMessage(`topic must be one of: ${SUPPORT_TOPICS.join(", ")}`),
  body("orderId").optional({ values: "falsy" }).isMongoId().withMessage("Choose one of your own orders"),
  body("subject")
    .exists({ values: "falsy" })
    .withMessage("Add a subject")
    .bail()
    .isString()
    .trim()
    .isLength({ min: 3, max: 120 })
    .withMessage("Keep the subject between 3 and 120 characters"),
  messageRule(),
];

const listRules = [
  query("status").optional().isIn(SUPPORT_STATUSES).withMessage("Unknown status"),
  query("topic").optional().isIn(SUPPORT_TOPICS).withMessage("Unknown topic"),
  query("waiting").optional().isIn(["true", "false"]).withMessage("waiting must be true or false"),
  query("search").optional().isString().isLength({ max: 100 }),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer").toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50").toInt(),
];

const statusRule = (optional) =>
  (optional ? body("status").optional() : body("status")).isIn(SUPPORT_STATUSES).withMessage(`status must be one of: ${SUPPORT_STATUSES.join(", ")}`);

const router = express.Router();

// POST /api/support — the contact form (guests and signed-in customers)
router.post("/", formLimiter, optionalAuth, validate(createRules), async (req, res) => {
  const data = await supportService.createRequest(req.user?.userId, req.body);
  sendSuccess(res, { status: 201, message: `Thanks! Your request ${data.requestNumber} has reached our team.`, data });
});

// GET /api/support/mine — "My requests"
router.get("/mine", authenticate, async (req, res) => {
  sendSuccess(res, { message: "Your requests", data: await supportService.listMine(req.user.userId) });
});

// GET /api/support/mine/:id — one request with its conversation
router.get("/mine/:id", authenticate, validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Your request", data: await supportService.getMine(req.user.userId, req.params.id) });
});

// POST /api/support/mine/:id/replies — { message }
router.post("/mine/:id/replies", authenticate, validate([idParam(), messageRule()]), async (req, res) => {
  const data = await supportService.replyAsCustomer(req.user.userId, req.params.id, req.body);
  sendSuccess(res, { status: 201, message: "Message sent", data });
});

// A guest's request through the private link from the contact form and the emails.
const keyRules = [
  param("number").matches(/^SR-\d{6}-\d{4,}$/i).withMessage("Unknown request"),
  query("key").optional().isString().isLength({ max: 64 }),
  body("key").optional().isString().isLength({ max: 64 }),
];

// GET /api/support/requests/:number?key= — the conversation
router.get("/requests/:number", validate(keyRules), async (req, res) => {
  sendSuccess(res, { message: "Your request", data: await supportService.getByKey(req.params.number, req.query.key) });
});

// POST /api/support/requests/:number/replies — { key, message }
router.post("/requests/:number/replies", formLimiter, validate([...keyRules, messageRule()]), async (req, res) => {
  const data = await supportService.replyByKey(req.params.number, req.body.key, req.body);
  sendSuccess(res, { status: 201, message: "Message sent", data });
});

// GET /api/support?status=&topic=&waiting=&search= — the inbox (admin)
router.get("/", staffOnly("community"), validate(listRules), async (req, res) => {
  const { items, meta } = await supportService.listRequests({
    status: req.query.status,
    topic: req.query.topic,
    waiting: req.query.waiting === "true",
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });
  sendSuccess(res, { message: "Support requests", data: items, meta });
});

// GET /api/support/:id (admin)
router.get("/:id", staffOnly("community"), validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Support request", data: await supportService.getRequest(req.params.id) });
});

// POST /api/support/:id/replies — { message, status? } (admin)
router.post("/:id/replies", staffOnly("community"), validate([idParam(), messageRule(), statusRule(true)]), async (req, res) => {
  const data = await supportService.replyAsStaff(req.params.id, req.user.userId, req.body);
  sendSuccess(res, { status: 201, message: "Reply sent", data });
});

// PATCH /api/support/:id/status — { status } (admin)
router.patch("/:id/status", staffOnly("community"), validate([idParam(), statusRule(false)]), async (req, res) => {
  const data = await supportService.setStatus(req.params.id, req.body);
  sendSuccess(res, { message: "Status updated", data });
});

module.exports = router;
