const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");

const colorSchema = new mongoose.Schema(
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
      trim: true,
    },

    hexCode: {
      type: String,
      trim: true,
      match: /^#(?:[0-9a-fA-F]{3}){1,2}$/,
    },

    image: {
      type: String,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

// One name per colour, whatever the case ("Leather" and "leather" clash).
colorSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Color", colorSchema);