const express = require("express");
const { body, query } = require("express-validator");

const newsletterService = require("./newsletter.service");
const validate = require("../../middleware/validate");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { emailRule } = require("../auth/auth.validator");
const { SUBSCRIBER_SOURCES, SUBSCRIBER_STATUSES } = require("../../constants/enums");
const { adminOnly } = require("../../middleware/auth");
const { idParam } = require("../../utils/validators");

const subscribeRules = [
  emailRule(),
  body("source").optional().isIn(SUBSCRIBER_SOURCES).withMessage(`source must be one of: ${SUBSCRIBER_SOURCES.join(", ")}`),
];

const MESSAGES = {
  subscribed: "Thanks for subscribing",
  resubscribed: "Welcome back, you are subscribed again",
  already_subscribed: "You are already subscribed",
};

const router = express.Router();

// POST /api/newsletter/subscribe — { email, source? } (public)
router.post("/subscribe", formLimiter, validate(subscribeRules), async (req, res) => {
  const data = await newsletterService.subscribe({ email: req.body.email, source: req.body.source });
  sendSuccess(res, { status: data.status === "subscribed" ? 201 : 200, message: MESSAGES[data.status], data });
});

// POST /api/newsletter/unsubscribe — { token } from the email link (public)
router.post(
  "/unsubscribe",
  formLimiter,
  validate([
    body("token")
      .isString()
      .withMessage("This unsubscribe link is not valid")
      .bail()
      .matches(/^[a-f0-9]{48}$/)
      .withMessage("This unsubscribe link is not valid"),
  ]),
  async (req, res) => {
    const data = await newsletterService.unsubscribe(req.body.token);
    sendSuccess(res, { message: "You have been unsubscribed", data });
  }
);

// GET /api/newsletter/subscribers?status=&search= (admin)
router.get(
  "/subscribers",
  adminOnly,
  validate([
    query("status").optional().isIn(SUBSCRIBER_STATUSES).withMessage("Unknown status"),
    query("search").optional().isString().isLength({ max: 100 }),
    query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer").toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).withMessage("limit must be between 1 and 100").toInt(),
  ]),
  async (req, res) => {
    const { items, meta } = await newsletterService.listSubscribers({
      status: req.query.status,
      search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
      page: req.query.page || 1,
      limit: req.query.limit || 20,
    });
    sendSuccess(res, { message: "Subscribers", data: items, meta });
  }
);

// PATCH /api/newsletter/subscribers/:id/status — { status } (admin)
router.patch(
  "/subscribers/:id/status",
  adminOnly,
  validate([idParam(), body("status").isIn(SUBSCRIBER_STATUSES).withMessage(`status must be one of: ${SUBSCRIBER_STATUSES.join(", ")}`)]),
  async (req, res) => {
    const data = await newsletterService.setStatus(req.params.id, req.body);
    sendSuccess(res, { message: data.status === "subscribed" ? "Subscribed again" : "Unsubscribed", data });
  }
);

module.exports = router;
