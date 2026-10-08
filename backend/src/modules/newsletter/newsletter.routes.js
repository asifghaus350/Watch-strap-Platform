const express = require("express");
const { body } = require("express-validator");

const newsletterService = require("./newsletter.service");
const validate = require("../../middleware/validate");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { emailRule } = require("../auth/auth.validator");
const { SUBSCRIBER_SOURCES } = require("../../constants/enums");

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

module.exports = router;
