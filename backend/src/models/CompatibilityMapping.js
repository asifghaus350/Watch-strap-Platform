const mongoose = require("mongoose");

const compatibilityMappingSchema = new mongoose.Schema(
  {
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      required: [true, "Variant ID is required"],
    },

    watchBrandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchBrand",
      required: [true, "Watch brand ID is required"],
    },

    watchSeriesId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchSeries",
      default: null,
    },

    watchModelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchModel",
      default: null,
    },

    watchSizeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchSize",
      default: null,
    },

    lugWidthId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LugWidth",
      required: [true, "Lug width ID is required"],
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

/*
 * Prevent duplicate compatibility mappings.
 *
 * Same:
 * variant + model + size + lug width
 *
 * cannot exist more than once.
 */
compatibilityMappingSchema.index(
  {
    variantId: 1,
    watchModelId: 1,
    watchSizeId: 1,
    lugWidthId: 1,
  },
  {
    unique: true,
  }
);

/*
 * Supports Find My Strap compatibility lookups.
 */
compatibilityMappingSchema.index({
  watchModelId: 1,
  watchSizeId: 1,
  lugWidthId: 1,
});

/*
 * Supports reverse lookup by product variant.
 */
compatibilityMappingSchema.index({
  variantId: 1,
});

const CompatibilityMapping = mongoose.model(
  "CompatibilityMapping",
  compatibilityMappingSchema
);

module.exports = CompatibilityMapping;