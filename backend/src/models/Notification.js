const mongoose = require("mongoose");

const { ORDER_UPDATE_EVENTS, NOTIFICATION_STATUSES, NOTIFICATION_CHANNELS } = require("../constants/enums");

/**
 * One order update sent to a customer (modules/notifications). The unique
 * index makes each event go out once per order and channel, even when two
 * requests trigger it together.
 */
const notificationSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    channel: { type: String, enum: NOTIFICATION_CHANNELS, default: "whatsapp" },
    event: { type: String, enum: ORDER_UPDATE_EVENTS, required: true },
    // The number it went to, 10 digits (Indian mobile), or the email address.
    to: { type: String, required: true },
    // The message as the customer reads it (also what development prints).
    text: { type: String, default: "" },
    status: { type: String, enum: NOTIFICATION_STATUSES, default: "sending" },
    providerMessageId: { type: String, default: null },
    error: { type: String, default: null },
    attempts: { type: Number, default: 0 },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ orderId: 1, channel: 1, event: 1 }, { unique: true });

module.exports = mongoose.model("Notification", notificationSchema);
