const mongoose = require("mongoose");

/**
 * Links a strap variant to watches it fits. Only used for brands whose
 * compatibilityMode is "explicit" (proprietary fittings such as Apple Watch).
 * Traditional watches match by lug width and need no rows here.
 *
 * Empty levels widen the mapping: no size = every size of the model,
 * no model = every model of the series, no series = the whole brand.
 */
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
 * Prevent duplicate mappings. The key covers the whole watch hierarchy so a
 * brand-level mapping for Apple and one for Samsung on the same variant are
 * different mappings, not duplicates.
 */
compatibilityMappingSchema.index(
  {
    variantId: 1,
    watchBrandId: 1,
    watchSeriesId: 1,
    watchModelId: 1,
    watchSizeId: 1,
  },
  {
    unique: true,
    name: "unique_variant_watch_hierarchy",
  }
);

// Find My Strap: variants for a brand / series / model / size.
compatibilityMappingSchema.index({
  watchBrandId: 1,
  watchSeriesId: 1,
  watchModelId: 1,
  watchSizeId: 1,
  isActive: 1,
});

const CompatibilityMapping = mongoose.model(
  "CompatibilityMapping",
  compatibilityMappingSchema
);

module.exports = CompatibilityMapping;
