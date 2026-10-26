const express = require("express");

const cartController = require("./cart.controller");
const { addItemRules, addItemsRules, updateItemRules, variantParamRules, guestItemsRules } = require("./cart.validator");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");
const { body } = require("express-validator");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { turnOffReminders } = require("./cartReminder.service");

const router = express.Router();

// POST /api/cart/preview — public: prices a guest cart kept in the browser
router.post("/preview", validate(guestItemsRules), cartController.previewCart);

// Everything else works on the logged-in customer's own cart.
// POST /api/cart/reminders/off — { userId, key }: the cart reminder email's "turn them off" link (E50)
router.post(
  "/reminders/off",
  formLimiter,
  validate([body("userId").isMongoId().withMessage("This link is not valid"), body("key").isString().isLength({ min: 32, max: 32 }).withMessage("This link is not valid")]),
  async (req, res) => {
    await turnOffReminders(req.body);
    sendSuccess(res, { message: "Cart reminder emails are off", data: null });
  }
);

router.use(authenticate);

// GET /api/cart — items with live prices, stock issues and totals
router.get("/", cartController.getCart);

// POST /api/cart/items — { variantId, quantity? } adds to any existing quantity
router.post("/items", validate(addItemRules), cartController.addItem);

// POST /api/cart/items/bulk — { items: [{ variantId, quantity }] }, all or nothing (sets)
router.post("/items/bulk", validate(addItemsRules), cartController.addItems);

// PUT /api/cart/items/:variantId — { quantity }
router.put("/items/:variantId", validate(updateItemRules), cartController.updateItem);

// DELETE /api/cart/items/:variantId
router.delete("/items/:variantId", validate(variantParamRules), cartController.removeItem);

// DELETE /api/cart
router.delete("/", cartController.clearCart);

// POST /api/cart/merge — { items } from the guest cart, after login
router.post("/merge", validate(guestItemsRules), cartController.mergeGuestCart);

module.exports = router;
