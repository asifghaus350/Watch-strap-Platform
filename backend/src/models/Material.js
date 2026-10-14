const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");

const materialSchema = new mongoose.Schema(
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

// One name per material, whatever the case ("Leather" and "leather" clash).
materialSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Material", materialSchema);