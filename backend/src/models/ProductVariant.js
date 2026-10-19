const mongoose = require("mongoose");

const { STRAP_FITTINGS } = require("../constants/enums");
const { PRODUCT_KINDS, DIAL_COLOURS, values } = require("../constants/watches");

const paiseField = (required) => ({
  type: Number,
  required,
  min: 0,
  validate: {
    validator: (value) => value === null || value === undefined || Number.isInteger(value),
    message: "Amounts must be whole paise (integers)",
  },
});

/**
 * A purchasable configuration of a product. All money is integer paise.
 */
const productVariantSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    // Copied from the product (M11), so variant queries can keep straps and
    // watches apart without a lookup. Variants saved before M11 have none.
    productKind: { type: String, enum: PRODUCT_KINDS, default: "strap" },

    // Watches: the dial colour of this variant (the swatch on the watch page).
    dialColour: { type: String, enum: [...values(DIAL_COLOURS), null], default: null },

    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },

    price: paiseField(true),

    compareAtPrice: {
      ...paiseField(false),
      default: null,
    },

    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Material",
    },

    colorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Color",
    },

    /**
     * standard straps match traditional watches by lug width;
     * proprietary straps only match through compatibility mappings.
     */
    fitting: {
      type: String,
      enum: STRAP_FITTINGS,
      default: "standard",
    },

    // Required for standard straps, optional for proprietary ones.
    lugWidthId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LugWidth",
      required: [
        function () {
          // A watch's lug width lives on the product (watch.lugWidthId).
          return this.fitting !== "proprietary" && this.productKind !== "watch";
        },
        "Lug width is required for standard straps",
      ],
    },

    /**
     * Customer-facing size option, e.g. "Small · 40–42mm" for a proprietary
     * Apple band. Standard straps leave it empty and show their lug width.
     */
    optionLabel: {
      type: String,
      trim: true,
    },

    strapLength: {
      type: String,
      trim: true,
    },

    // Supported wrist circumference range in mm, e.g. 150–200.
    wristSizeMin: {
      type: Number,
      min: 0,
    },

    wristSizeMax: {
      type: Number,
      min: 0,
    },

    closureType: {
      type: String,
      trim: true,
    },

    thickness: {
      type: Number,
      min: 0,
    },

    images: [
      {
        type: String,
        trim: true,
      },
    ],

    stock: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Stock must be an integer.",
      },
    },

    lowStockThreshold: {
      type: Number,
      default: 5,
      min: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productVariantSchema.index({ productId: 1, isActive: 1 });
// Find My Strap (lug-width mode)
productVariantSchema.index({ lugWidthId: 1, fitting: 1, isActive: 1 });
productVariantSchema.index({ materialId: 1 });
productVariantSchema.index({ colorId: 1 });
// Admin inventory and the dashboard: lowest stock first. Low and sold-out
// variants are at the start of this index, so their lists stop early.
productVariantSchema.index({ stock: 1, sku: 1 });

module.exports = mongoose.model("ProductVariant", productVariantSchema);
