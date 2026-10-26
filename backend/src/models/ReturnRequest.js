const mongoose = require("mongoose");

const { RETURN_STATUSES, RETURN_REASONS } = require("../constants/enums");

/** One order line asked back: `index` is its place in order.items. */
const returnItemSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true, min: 0 },
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductVariant", required: true },
    productName: { type: String, required: true },
    variantName: { type: String },
    sku: { type: String, required: true },
    image: { type: String, default: null },
    kind: { type: String, enum: ["strap", "watch"], default: "strap" },
    condition: { type: String, enum: ["new", "vintage", null], default: null },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const returnEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: RETURN_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    // The staff member, or the customer; null for a guest.
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

/**
 * A customer's request to send items of a delivered order back (customer
 * item 6). The team approves or rejects it; once the parcel is back, they
 * complete it, which puts the stock back and refunds the money (the whole
 * order through the order's own "returned" step, or only these items).
 */
const returnRequestSchema = new mongoose.Schema(
  {
    // RR-YYMMDD-NNNN, numbered from 1 each day (Indian time).
    returnNumber: { type: String, required: true, unique: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    orderNumber: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: {
      type: [returnItemSchema],
      validate: { validator: (items) => items.length > 0, message: "Choose at least one item to return" },
    },
    reason: { type: String, enum: RETURN_REASONS, required: true },
    details: { type: String, trim: true, maxlength: 1000, default: "" },
    images: { type: [String], default: [] },
    status: { type: String, enum: RETURN_STATUSES, default: "requested" },
    // Shown to the customer: how to send it back (approved) or why not (rejected).
    staffMessage: { type: String, trim: true, maxlength: 1000, default: "" },
    // What was paid back when it was completed, in paise.
    refundAmount: { type: Number, default: null, min: 0 },
    refundNote: { type: String, trim: true, maxlength: 300, default: "" },
    // Razorpay's refund id when the money went back through Razorpay; null when the team pays it back by hand.
    refundId: { type: String, default: null },
    // True when completing it returned the whole order (order status "returned").
    wholeOrder: { type: Boolean, default: false },
    history: { type: [returnEventSchema], default: [] },
  },
  { timestamps: true }
);

// The admin list (by status, newest first), an order's requests, and "one open request per order".
returnRequestSchema.index({ status: 1, createdAt: -1 });
returnRequestSchema.index({ userId: 1, createdAt: -1 });
returnRequestSchema.index({ orderId: 1, createdAt: -1 });
returnRequestSchema.index(
  { orderId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["requested", "approved"] } } }
);

module.exports = mongoose.model("ReturnRequest", returnRequestSchema);
