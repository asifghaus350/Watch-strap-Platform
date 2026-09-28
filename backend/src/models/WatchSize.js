const mongoose = require("mongoose");

const watchSizeSchema = new mongoose.Schema(
  {
    modelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WatchModel",
      required: [true, "Watch model is required"],
    },

    label: {
      type: String,
      required: [true, "Watch size label is required"],
      trim: true,
    },

    dimensions: {
      type: String,
      trim: true,
      default: null,
    },

    lugWidthId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LugWidth",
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

// A model cannot have the same size label twice (e.g. two "45mm").
watchSizeSchema.index(
  { modelId: 1, label: 1 },
  { unique: true }
);

const WatchSize = mongoose.model("WatchSize", watchSizeSchema);

module.exports = WatchSize;