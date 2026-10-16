const mongoose = require("mongoose");

const { SUPPORT_STATUSES, SUPPORT_TOPICS } = require("../constants/enums");

/** One message in a request's conversation. */
const messageSchema = new mongoose.Schema(
  {
    from: { type: String, enum: ["customer", "staff"], required: true },
    // The staff member or the signed-in customer; null for a guest.
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    body: { type: String, required: true, trim: true, maxlength: 3000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

/**
 * A question sent from the contact form. Signed-in customers follow the
 * conversation in "My requests"; guests through a private link (made from
 * the request id and the server secret, see support.service accessKey).
 * Both are emailed when the team replies, when they left an email.
 */
const supportRequestSchema = new mongoose.Schema(
  {
    // SR-YYMMDD-NNNN, numbered from 1 each day (Indian time).
    requestNumber: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, default: null },
    phone: { type: String, trim: true, default: null },
    topic: { type: String, enum: SUPPORT_TOPICS, default: "other" },
    // The customer's own order this is about, if any.
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: SUPPORT_STATUSES, default: "open" },
    messages: { type: [messageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now },
    // Who wrote last, so the inbox can show "waiting for us".
    lastMessageFrom: { type: String, enum: ["customer", "staff"], default: "customer" },
  },
  { timestamps: true }
);

// The admin inbox (by status, latest activity first) and "My requests".
supportRequestSchema.index({ status: 1, lastMessageAt: -1 });
supportRequestSchema.index({ userId: 1, lastMessageAt: -1 });

module.exports = mongoose.model("SupportRequest", supportRequestSchema);
