const express = require("express");
const { body } = require("express-validator");

const paymentService = require("./payment.service");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");

const createRules = [body("orderId").isMongoId().withMessage("orderId must be a valid id")];

const verifyRules = [
  body("paymentId").isMongoId().withMessage("paymentId must be a valid id"),
  body("providerOrderId")
    .isString()
    .withMessage("providerOrderId is required")
    .bail()
    .isLength({ min: 1, max: 100 })
    .withMessage("providerOrderId is required"),
  body("outcome").isIn(["success", "failure"]).withMessage("outcome must be success or failure"),
  // Razorpay only: its payment id and signature, sent with a success.
  body("gatewayPaymentId").optional().isString().isLength({ max: 100 }),
  body("signature").optional().isString().isLength({ max: 200 }),
];

const router = express.Router();

// POST /api/payments/razorpay-webhook — Razorpay, signed with RAZORPAY_WEBHOOK_SECRET (no sign-in)
router.post("/razorpay-webhook", async (req, res) => {
  const data = await paymentService.handleRazorpayWebhook(req.rawBody, req.get("X-Razorpay-Signature"), req.body);
  sendSuccess(res, { message: "Webhook received", data });
});

router.use(authenticate);

// POST /api/payments/create — { orderId } opens a payment attempt (Razorpay, or the simulated gateway)
router.post("/create", validate(createRules), async (req, res) => {
  const data = await paymentService.createPayment(req.user.userId, req.body.orderId);
  sendSuccess(res, { status: 201, message: "Payment started", data });
});

// POST /api/payments/verify — { paymentId, providerOrderId, outcome, gatewayPaymentId?, signature? }
router.post("/verify", validate(verifyRules), async (req, res) => {
  const data = await paymentService.verifyPayment(req.user.userId, req.body);
  const message = data.payment.status === "paid" ? "Payment successful" : "Payment failed";
  sendSuccess(res, { message, data });
});

// GET /api/payments/:id — own payment (admins: any)
router.get("/:id", validate([idParam()]), async (req, res) => {
  const data = await paymentService.getPayment(req.params.id, req.user);
  sendSuccess(res, { message: "Payment retrieved", data });
});

module.exports = router;
