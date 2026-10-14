const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");
const { CATEGORY_TYPES } = require("../constants/enums");

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    type: {
      type: String,
      required: true,
      enum: CATEGORY_TYPES,
      trim: true,
    },

    image: {
      type: String,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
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

categorySchema.index({ type: 1, isActive: 1 });

// One name per category, whatever the case ("Leather" and "leather" clash).
categorySchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Category", categorySchema);