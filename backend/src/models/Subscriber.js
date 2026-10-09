const crypto = require("crypto");
const mongoose = require("mongoose");

const { SUBSCRIBER_SOURCES, SUBSCRIBER_STATUSES } = require("../constants/enums");

/**
 * A newsletter subscriber. Signing up again after unsubscribing reuses the
 * same document, so an email appears only once.
 */
const subscriberSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required"],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"],
    },
    status: { type: String, enum: SUBSCRIBER_STATUSES, default: "subscribed" },
    // Where the sign-up form was: the homepage section or the footer.
    source: { type: String, enum: SUBSCRIBER_SOURCES, default: "homepage" },
    subscribedAt: { type: Date, default: Date.now },
    unsubscribedAt: { type: Date, default: null },
    // Goes in the unsubscribe link of every newsletter email. Never listed.
    unsubscribeToken: {
      type: String,
      default: () => crypto.randomBytes(24).toString("hex"),
      select: false,
    },
  },
  { timestamps: true }
);

subscriberSchema.index({ email: 1 }, { unique: true });
// The admin list (newest first, by status).
subscriberSchema.index({ status: 1, subscribedAt: -1 });
subscriberSchema.index({ unsubscribeToken: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Subscriber", subscriberSchema);
