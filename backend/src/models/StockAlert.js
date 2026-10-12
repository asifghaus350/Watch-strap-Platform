const mongoose = require("mongoose");

const { STOCK_ALERT_STATUSES } = require("../constants/enums");

/**
 * "Tell me when it's back": an email to send once a sold-out variant has
 * stock again. A guest leaves an email; a signed-in customer's comes from
 * the account (or is typed, for a mobile-only account).
 */
const stockAlertSchema = new mongoose.Schema(
  {
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductVariant", required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    email: { type: String, required: true, lowercase: true, trim: true },
    status: { type: String, enum: STOCK_ALERT_STATUSES, default: "waiting" },
    notifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One waiting alert per email and variant.
stockAlertSchema.index({ variantId: 1, email: 1 }, { unique: true, partialFilterExpression: { status: "waiting" } });
// The alerts to send when a variant is restocked, and the admin counts.
stockAlertSchema.index({ variantId: 1, status: 1 });
// "My alerts".
stockAlertSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("StockAlert", stockAlertSchema);
