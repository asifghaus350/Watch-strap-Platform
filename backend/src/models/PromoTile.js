const mongoose = require("mongoose");

const { PROMO_TILE_PLACEMENTS, values } = require("../constants/watches");

/**
 * A promotional tile in Watch Reborn (M11 Part 2): shown two columns wide
 * inside a listing grid, after `position` cards, or on the Watch Reborn
 * home. Live while switched on and inside its dates.
 */
const promoTileSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    text: { type: String, trim: true, maxlength: 200, default: "" },
    image: { type: String, trim: true, default: null },
    // An address on this site ("/reborn/brand/casio") or https.
    link: { type: String, required: true, trim: true, maxlength: 300 },
    linkLabel: { type: String, trim: true, maxlength: 30, default: "Shop now" },
    placement: { type: String, enum: values(PROMO_TILE_PLACEMENTS), required: true },
    // Shown after this many cards (on the first page of a listing).
    position: { type: Number, min: 0, max: 48, default: 4 },
    // dark: white text on the deep brand colour; light: ink on sand.
    tone: { type: String, enum: ["dark", "light"], default: "dark" },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

promoTileSchema.index({ placement: 1, isActive: 1, position: 1 });

module.exports = mongoose.model("PromoTile", promoTileSchema);
