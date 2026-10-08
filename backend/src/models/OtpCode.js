const mongoose = require("mongoose");

/**
 * A one-time sign-in code sent to a mobile number. Only a hash of the code
 * is stored. MongoDB deletes the document once it expires (TTL index), so
 * old codes never pile up.
 */
const otpCodeSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
    codeHash: { type: String, required: true },
    // Wrong guesses so far; the code stops working after the limit.
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The latest code for a number, and how many were sent recently.
otpCodeSchema.index({ phone: 1, createdAt: -1 });
// Removes each code at its expiry time.
otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("OtpCode", otpCodeSchema);
