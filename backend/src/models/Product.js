const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");

/**
 * The marketing identity of a strap (name, story, images, categories).
 * Everything purchasable — SKU, price, stock, material, colour, lug width —
 * lives on ProductVariant.
 */
const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    shortDescription: {
      type: String,
      trim: true,
    },

    /**
     * Must include at least one category of type "strapType"
     * (enforced in the product service).
     */
    categoryIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
      validate: {
        validator: (ids) => ids.length > 0,
        message: "At least one category is required",
      },
    },

    collectionIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Collection",
      },
    ],

    images: {
      type: [{ type: String, trim: true }],
      validate: {
        validator: (images) => images.length > 0,
        message: "At least one product image is required",
      },
    },

    careInstructions: {
      type: String,
      trim: true,
    },

    warranty: {
      type: String,
      trim: true,
    },

    // Merchandising flags set by admins.
    isFeatured: {
      type: Boolean,
      default: false,
    },

    // Not `isNew`: that name is reserved by Mongoose for its insert/update flag.
    isNewArrival: {
      type: Boolean,
      default: false,
    },

    // Forces the product into "Best sellers" regardless of soldCount.
    bestSellerOverride: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    /*
     * Derived fields, recalculated by the service whenever a variant
     * changes. Never accepted from API requests.
     */
    minPrice: {
      type: Number, // paise, lowest active variant price
      default: null,
    },

    maxPrice: {
      type: Number, // paise, highest active variant price
      default: null,
    },

    onSale: {
      type: Boolean, // any active variant has compareAtPrice > price
      default: false,
    },

    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    soldCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ isActive: 1, categoryIds: 1 });
productSchema.index({ isActive: 1, minPrice: 1 });
productSchema.index({ isActive: 1, soldCount: -1 });
productSchema.index({ isActive: 1, createdAt: -1 });

// One name per product, whatever the case ("Leather" and "leather" clash).
productSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Product", productSchema);
