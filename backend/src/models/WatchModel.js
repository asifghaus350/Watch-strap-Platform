const mongoose = require("mongoose");

const watchModelSchema = new mongoose.Schema(
  {
    seriesId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchSeries",
      required: [true, "Watch series is required"],
    },

    name: {
      type: String,
      required: [true, "Watch model name is required"],
      trim: true,
    },

    slug: {
      type: String,
      required: [true, "Watch model slug is required"],
      trim: true,
      lowercase: true,
    },

    // Tile image for the mega menu, e.g. a photo of the watch.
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

watchModelSchema.index(
  { seriesId: 1, slug: 1 },
  { unique: true }
);

const WatchModel = mongoose.model("WatchModel", watchModelSchema);

module.exports = WatchModel;