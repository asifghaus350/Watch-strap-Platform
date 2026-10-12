const mongoose = require("mongoose");

/**
 * A set of straps sold together for one price (modules/bundles): one strap
 * of each product, in any size and colour the customer picks. The cart
 * gives the saving automatically through the promotion engine (type "set"),
 * so a set competes with the other discount offers.
 */
const bundleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    // Optional cover; the storefront shows the straps' photos without one.
    image: { type: String, trim: true, default: "" },

    // 2 to 4 different products, in the order they are shown.
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true }],
    // Paise, for one strap of each product.
    price: {
      type: Number,
      required: true,
      min: 100,
      validate: { validator: Number.isInteger, message: "Price must be a whole number of paise" },
    },

    isActive: { type: Boolean, default: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    // Lower comes first on the sets page.
    sortOrder: { type: Number, min: 0, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// Live sets for the storefront and every cart pricing.
bundleSchema.index({ isActive: 1, sortOrder: 1 });
// "Save with a set" on a product page.
bundleSchema.index({ productIds: 1 });

module.exports = mongoose.model("Bundle", bundleSchema);
