const mongoose = require("mongoose");

/**
 * A newsletter email to the store's subscribers. Written and tried out as a
 * draft, then sent once: "sending" while the emails go out in the
 * background, "sent" with the counts when done.
 */
const newsletterSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    // The light text format of pages and posts (utils/lightFormat.js).
    body: { type: String, required: true, maxlength: 20000 },
    status: { type: String, enum: ["draft", "sending", "sent"], default: "draft" },
    recipientCount: { type: Number, default: 0 },
    sentCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    lastError: { type: String, default: null },
    // The last subscriber handled, saved after every email: a restart picks
    // up after it, so nobody gets the newsletter twice.
    resumeAfter: { type: mongoose.Schema.Types.ObjectId, default: null },
    sendingAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// The admin list: newest first.
newsletterSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Newsletter", newsletterSchema);
