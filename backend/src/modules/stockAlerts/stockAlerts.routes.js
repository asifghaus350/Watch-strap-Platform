const express = require("express");
const { body } = require("express-validator");

const stockAlerts = require("./stockAlerts.service");
const validate = require("../../middleware/validate");
const { authenticate, optionalAuth } = require("../../middleware/auth");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");

const router = express.Router();

// POST /api/stock-alerts — { variantId, email? }: email me when this sold-out strap is back
router.post(
  "/",
  formLimiter,
  optionalAuth,
  validate([
    body("variantId").isMongoId().withMessage("Choose the strap"),
    body("email").optional({ values: "falsy" }).isString().bail().trim().toLowerCase().isEmail().withMessage("Enter a valid email address"),
  ]),
  async (req, res) => {
    const { alert, created } = await stockAlerts.createAlert(req.user?.userId, req.body);
    sendSuccess(res, {
      status: created ? 201 : 200,
      message: `We will email ${alert.email} when it is back in stock`,
      data: { _id: alert._id, email: alert.email, status: alert.status },
    });
  }
);

// GET /api/stock-alerts/mine — the signed-in customer's alerts
router.get("/mine", authenticate, async (req, res) => {
  sendSuccess(res, { message: "Your stock alerts", data: await stockAlerts.listMine(req.user.userId) });
});

// DELETE /api/stock-alerts/:id — stop waiting for a strap
router.delete("/:id", authenticate, validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Alert removed", data: await stockAlerts.cancelMine(req.user.userId, req.params.id) });
});

module.exports = router;
