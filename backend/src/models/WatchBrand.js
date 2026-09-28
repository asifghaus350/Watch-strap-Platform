const mongoose = require("mongoose");

const {
  WATCH_BRAND_TYPES,
  COMPATIBILITY_MODES,
  DEFAULT_COMPATIBILITY_MODE,
} = require("../constants/enums");

const watchBrandSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Watch brand name is required"],
      trim: true,
    },

    slug: {
      type: String,
      required: [true, "Watch brand slug is required"],
      unique: true,
      trim: true,
      lowercase: true,
    },

    logo: {
      type: String,
      trim: true,
      default: null,
    },

    type: {
      type: String,
      enum: WATCH_BRAND_TYPES,
      required: [true, "Watch brand type is required"],
    },

    /**
     * How Find My Strap matches straps for this brand (see enums.js).
     * Defaults from `type`: smart → explicit, traditional → lugWidth.
     */
    compatibilityMode: {
      type: String,
      enum: COMPATIBILITY_MODES,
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

watchBrandSchema.pre("validate", function () {
  if (!this.compatibilityMode && this.type) {
    this.compatibilityMode = DEFAULT_COMPATIBILITY_MODE[this.type];
  }
});

const WatchBrand = mongoose.model("WatchBrand", watchBrandSchema);

module.exports = WatchBrand;
