const express = require("express");

const settingsService = require("./settings.service");
const { canSendWhatsApp } = require("../notifications/whatsapp");
const shiprocket = require("../shipping/shiprocket");
const { onlineMode } = require("../payments/razorpay");
const { updateSettingsRules } = require("./settings.validator");
const validate = require("../../middleware/validate");
const { adminOnly, optionalAuth } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

// GET /api/settings — public: store name, contact, announcement bar,
// shipping rules and homepage sections, plus `features` the server has set up
router.get("/", optionalAuth, async (req, res) => {
  const all = await settingsService.getSettings();
  // Where team alerts go is for the owner only (Store settings), not for shoppers.
  const { alertEmail, ...data } = all;
  if (req.user?.role === "admin") data.alertEmail = alertEmail;
  sendSuccess(res, { message: "Store settings retrieved", data: { ...data, features: { whatsappUpdates: canSendWhatsApp(), courierBooking: shiprocket.isConfigured(), onlinePayment: onlineMode() } } });
});

// PUT /api/settings — admin, partial. homepageSections (when sent) is the
// full list in its new order.
router.put("/", adminOnly, validate(updateSettingsRules), async (req, res) => {
  const { settings, changed } = await settingsService.updateSettings(req.body, req.user.userId);
  // The form sends every field; the activity log names only those that changed.
  res.locals.changedFields = changed;
  sendSuccess(res, { message: "Store settings saved", data: settings });
});

module.exports = router;
