const mongoose = require("mongoose");

/**
 * A signed-out token. JWTs cannot be taken back, so signing out stores the
 * token's id (`jti`) until the moment the token would have expired anyway;
 * MongoDB then deletes the entry (TTL index).
 */
const revokedTokenSchema = new mongoose.Schema(
  {
    jti: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

revokedTokenSchema.index({ jti: 1 }, { unique: true });
revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("RevokedToken", revokedTokenSchema);
