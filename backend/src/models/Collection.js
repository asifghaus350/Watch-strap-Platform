const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");

const collectionSchema = new mongoose.Schema(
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

    description: {
      type: String,
      trim: true,
    },

    image: {
      type: String,
      trim: true,
    },

    featured: {
      type: Boolean,
      default: false,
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

collectionSchema.index({ featured: 1, isActive: 1 });

// One name per collection, whatever the case ("Leather" and "leather" clash).
collectionSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Collection", collectionSchema);