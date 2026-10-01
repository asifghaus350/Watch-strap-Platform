const mongoose = require("mongoose");

const { REVIEW_STATUSES } = require("../constants/enums");
const { maxReviewImages } = require("../config/commerce");

/**
 * A verified review: written by the customer who received the strap, for
 * one item of one delivered order. Shown only after an admin approves it.
 */
const reviewSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },

    // Copied from the order item, e.g. "Tan · 20mm", so the review says what was bought.
    variantName: {
      type: String,
      default: null,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be a whole number from 1 to 5",
      },
    },

    title: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },

    images: {
      type: [{ type: String, trim: true }],
      validate: {
        validator: (images) => images.length <= maxReviewImages,
        message: `A review can have up to ${maxReviewImages} photos`,
      },
    },

    status: {
      type: String,
      enum: REVIEW_STATUSES,
      default: "pending",
    },

    // Why it was rejected or hidden; shown to the customer.
    moderationNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },

    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    moderatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// One review per item of an order.
reviewSchema.index({ userId: 1, orderId: 1, variantId: 1 }, { unique: true });
// Product page and the moderation queue.
reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("Review", reviewSchema);
