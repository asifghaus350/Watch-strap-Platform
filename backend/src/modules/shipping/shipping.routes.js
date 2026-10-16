const crypto = require("crypto");
const express = require("express");

const orderService = require("../orders/order.service");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

/** Compares the webhook token without leaking its length or content through timing. */
const sameToken = (sent, expected) => {
  const a = crypto.createHash("sha256").update(String(sent || "")).digest();
  const b = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
};

// POST /api/shipping/courier-updates — Shiprocket's tracking webhook (D43).
// Set its URL to <API>/api/shipping/courier-updates (Shiprocket refuses URLs
// containing "shiprocket") and its token to SHIPROCKET_WEBHOOK_TOKEN; it is
// sent in the x-api-key header. Always answers 200 for a known token, so the
// courier does not retry updates for parcels this store does not know.
router.post("/courier-updates", async (req, res) => {
  const expected = process.env.SHIPROCKET_WEBHOOK_TOKEN;
  if (!expected || !sameToken(req.get("x-api-key"), expected)) {
    return res.status(401).json({ success: false, message: "Unknown webhook token" });
  }
  const { awb, current_status: status, current_timestamp: at } = req.body || {};
  const known = awb && status ? await orderService.applyCourierStatus({ awb, status, at }) : false;
  return sendSuccess(res, { message: known ? "Update recorded" : "No order with this tracking number", data: { known } });
});

module.exports = router;
