const mongoose = require("mongoose");

const lugWidthSchema = new mongoose.Schema(
  {
    value: {
      type: Number,
      required: [true, "Lug width value is required"],
      min: [0.1, "Lug width must be greater than 0"],
    },

    unit: {
      type: String,
      required: true,
      default: "mm",
      trim: true,
      lowercase: true,
      enum: { values: ["mm"], message: "Lug widths are measured in mm" },
    },

    label: {
      type: String,
      required: [true, "Lug width label is required"],
      trim: true,
    },

    // Tile image for the "Shop by lug width" menu.
    image: {
      type: String,
      trim: true,
      default: null,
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

/*
 * Prevent duplicate technical widths.
 * Example:
 * 20 + mm  -> allowed once
 * 20 + mm  -> duplicate, rejected
 */
lugWidthSchema.index(
  { value: 1, unit: 1 },
  { unique: true }
);

const LugWidth = mongoose.model("LugWidth", lugWidthSchema);

module.exports = LugWidth;