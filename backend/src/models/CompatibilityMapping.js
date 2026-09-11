const mongoose = require("mongoose");

const compatibilityMappingSchema = new mongoose.Schema(
  {
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      required: [true, "Product variant is required"],
    },

    watchBrandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchBrand",
      required: [true, "Watch brand is required"],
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
      required: [true, "Lug width is required"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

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

compatibilityMappingSchema.index({
  watchBrandId: 1,
  watchSeriesId: 1,
  watchModelId: 1,
  watchSizeId: 1,
  lugWidthId: 1,
});

compatibilityMappingSchema.index({
  variantId: 1,
  isActive: 1,
});

const CompatibilityMapping = mongoose.model(
  "CompatibilityMapping",
  compatibilityMappingSchema
);

module.exports = CompatibilityMapping;