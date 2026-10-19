const express = require("express");
const { query } = require("express-validator");

const validate = require("../../middleware/validate");
const { sendSuccess } = require("../../utils/response");
const { estimateDelivery } = require("./delivery.service");

const router = express.Router();

// GET /api/delivery/estimate?pin=560001 — public: dispatch day and delivery window (M11 Part 3)
router.get(
  "/estimate",
  validate([query("pin").isString().trim().matches(/^[1-8]\d{5}$/).withMessage("Enter a valid 6-digit PIN code")]),
  (req, res) => {
    sendSuccess(res, { message: "Delivery estimate", data: estimateDelivery(req.query.pin) });
  }
);

module.exports = router;
