const mongoose = require("mongoose");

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

const WatchBrand = mongoose.model("WatchBrand", watchBrandSchema);

module.exports = WatchBrand;