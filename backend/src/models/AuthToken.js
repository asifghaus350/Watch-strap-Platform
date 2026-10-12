const mongoose = require("mongoose");

const { AUTH_TOKEN_PURPOSES } = require("../constants/enums");

/**
 * A one-time link sent by email: a password reset or an email
 * verification. Only a SHA-256 hash of the token is stored, so a database
 * leak does not hand out working links. MongoDB deletes each document once
 * it expires (TTL index).
 */
const authTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    purpose: { type: String, enum: AUTH_TOKEN_PURPOSES, required: true },
    tokenHash: { type: String, required: true },
    // The address the link was sent to; a verification link only counts for it.
    email: { type: String, required: true, lowercase: true, trim: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

authTokenSchema.index({ tokenHash: 1 }, { unique: true });
// The latest links of a user, for the resend wait and the hourly limit.
authTokenSchema.index({ userId: 1, purpose: 1, createdAt: -1 });
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AuthToken", authTokenSchema);
