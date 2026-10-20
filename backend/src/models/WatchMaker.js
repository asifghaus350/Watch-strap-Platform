const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");

/**
 * A watch brand sold in Watch Reborn (M11): Titan, Casio… Separate from the
 * strap finder's WatchBrand, which lists every watch a strap can fit; a
 * maker here is a brand the store sells watches of (new) or has vintage
 * pieces from.
 */
const watchMakerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    description: { type: String, trim: true, maxlength: 1000 },
    // Only with the brand's permission (dealer agreement).
    logo: { type: String, trim: true, default: null },
    banner: { type: String, trim: true, default: null },
    // The photo on the brand's tile (Watch Reborn home and All watches);
    // without one, the tile shows the brand's newest watch.
    tileImage: { type: String, trim: true, default: null },
    // The store is an authorised dealer: new watches carry the brand's warranty.
    isAuthorised: { type: Boolean, default: false },
    countryOfOrigin: { type: String, trim: true, maxlength: 60, default: null },
    sortOrder: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// One name per maker, whatever the case.
watchMakerSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("WatchMaker", watchMakerSchema);
