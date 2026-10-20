const mongoose = require("mongoose");

const { PAYMENT_STATUSES, PAYMENT_METHODS } = require("../constants/enums");

/**
 * The payment for one order. COD payments are marked paid on delivery;
 * mock online payments are paid when the simulated gateway verifies them.
 */
const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },

    // "cod", "razorpay" or "mockpay" (the simulated gateway)
    provider: {
      type: String,
      required: true,
    },

    // The gateway's reference for the current attempt.
    providerOrderId: {
      type: String,
      default: null,
    },

    // Set when the payment succeeds.
    transactionId: {
      type: String,
      default: null,
    },

    // paise
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: "INR",
      enum: ["INR"],
    },

    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
    },

    attempts: {
      type: Number,
      default: 0,
    },

    failureReason: {
      type: String,
      default: null,
    },

    paidAt: {
      type: Date,
      default: null,
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    // Razorpay's refund id, when the gateway sent the money back.
    refundId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// No { userId, createdAt } index: nothing lists payments by customer (C32).

module.exports = mongoose.model("Payment", paymentSchema);
