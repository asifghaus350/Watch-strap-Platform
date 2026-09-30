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
];

const router = express.Router();

router.use(authenticate);

// POST /api/payments/create — { orderId } opens a mock gateway attempt
router.post("/create", validate(createRules), async (req, res) => {
  const data = await paymentService.createPayment(req.user.userId, req.body.orderId);
  sendSuccess(res, { status: 201, message: "Payment started", data });
});

// POST /api/payments/verify — { paymentId, providerOrderId, outcome }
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
