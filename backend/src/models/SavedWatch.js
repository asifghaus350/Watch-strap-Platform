const mongoose = require("mongoose");

/**
 * A watch a customer owns ("My Watches"), so Find My Strap and product
 * pages can answer "does it fit my watch?" in one click.
 *
 * Either a watch from the catalogue (brand, and as far down as the
 * customer knows: series, model, case size) or, for a watch we do not
 * list, just its lug width.
 */
const savedWatchSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    nickname: { type: String, trim: true, maxlength: 60, default: "" },
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchBrand", default: null },
    seriesId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchSeries", default: null },
    modelId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchModel", default: null },
    sizeId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchSize", default: null },
    // For a watch we do not list, or to say which width a model with several takes.
    lugWidthId: { type: mongoose.Schema.Types.ObjectId, ref: "LugWidth", default: null },
  },
  { timestamps: true }
);

savedWatchSchema.index({ userId: 1, createdAt: 1 });

module.exports = mongoose.model("SavedWatch", savedWatchSchema);
