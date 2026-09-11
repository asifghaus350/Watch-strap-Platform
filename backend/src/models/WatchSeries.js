const mongoose = require("mongoose");

const watchSeriesSchema = new mongoose.Schema(
  {
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchBrand",
      required: [true, "Watch brand is required"],
    },

    name: {
      type: String,
      required: [true, "Watch series name is required"],
      trim: true,
    },

    slug: {
      type: String,
      required: [true, "Watch series slug is required"],
      trim: true,
      lowercase: true,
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

watchSeriesSchema.index(
  { brandId: 1, slug: 1 },
  { unique: true }
);

const WatchSeries = mongoose.model("WatchSeries", watchSeriesSchema);

module.exports = WatchSeries;
