const mongoose = require("mongoose");

/**
 * A vintage piece held for one shopper during checkout (M11 Part 4), so two
 * people cannot buy the one piece. One hold per variant (unique); MongoDB
 * deletes it after `expiresAt`, and every check also compares the time, so
 * a hold that has run out never blocks anyone.
 *
 * `holder` is "user:<id>" for a signed-in shopper or "guest:<key>" for a
 * guest browser.
 */
const reservationSchema = new mongoose.Schema(
  {
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductVariant", required: true, unique: true },
    holder: { type: String, required: true, maxlength: 80 },
    expiresAt: { type: Date, required: true },
    // When this shopper first held it: a hold is renewed only up to twice its length.
    heldSince: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

reservationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
reservationSchema.index({ holder: 1 });

module.exports = mongoose.model("Reservation", reservationSchema);
