const mongoose = require("mongoose");

const { PROMOTION_TYPES } = require("../constants/enums");

const integer = (min, max) => ({
  type: Number,
  min,
  max,
  default: null,
  validate: {
    validator: (value) => value === null || value === undefined || Number.isInteger(value),
    message: "Must be a whole number",
  },
});

/**
 * An automatic offer: no code to type. The promotion engine
 * (modules/promotions/promotion.engine.js) decides which ones apply to a
 * cart; which settings matter depends on `type` (see PROMOTION_TYPES).
 */
const promotionSchema = new mongoose.Schema(
  {
    // For the admin list, e.g. "Monsoon: second strap 20% off".
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // What customers see in the cart and on product pages.
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: "" },

    type: { type: String, enum: PROMOTION_TYPES, required: true },
    isActive: { type: Boolean, default: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    // Lower runs first when two offers tie, or when picking the gift.
    priority: { type: Number, min: 0, max: 100, default: 10 },

    // Subtotal of the eligible items needed, in paise.
    minSubtotal: { ...integer(0, 100000000), default: 0 },

    // Which products count. All empty: every product.
    // What the offer is for (M11 Part 4): straps, watches or both. Offers
    // saved before watches were sold have none and count as straps.
    appliesTo: { type: String, enum: ["straps", "watches", "both"], default: "straps" },
    scope: {
      categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
      collectionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Collection" }],
      productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    },

    percentOff: integer(1, 100),
    buyQuantity: integer(1, 10),
    getQuantity: integer(1, 10),
    bundleSize: integer(2, 10),
    bundlePrice: integer(100, 100000000),
    maxDiscount: integer(100, 100000000),
    giftVariantId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductVariant", default: null },

    // Optional limits: how many orders in all, and per customer, may use it.
    usageLimit: integer(1, 1000000),
    perCustomerLimit: integer(1, 100),
    // Orders that used it and were not cancelled (taken at checkout, given
    // back on cancellation, like a coupon).
    usedCount: { type: Number, default: 0, min: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// Loading the offers that can apply right now (every cart pricing).
promotionSchema.index({ isActive: 1, startAt: 1, endAt: 1 });

module.exports = mongoose.model("Promotion", promotionSchema);
