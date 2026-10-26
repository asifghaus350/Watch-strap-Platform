const mongoose = require("mongoose");

/**
 * A customer's cart. Only variant ids and quantities are stored: prices,
 * stock and totals are always recalculated from the live catalog when the
 * cart is read, so they can never go stale.
 */
const cartItemSchema = new mongoose.Schema(
  {
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be a whole number",
      },
    },

    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    items: [cartItemSchema],

    // Bumped by every change (see cart.service mutateCart). A change saves
    // only if nobody else changed the cart since it was read, so two
    // requests at once can never add the same strap twice. No default on
    // purpose: carts saved before it existed simply lack it.
    revision: { type: Number },

    // When the "you left something in your cart" email went out (E50);
    // every change to the cart clears it, so a changed cart can be reminded again.
    reminderSentAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Cart", cartSchema);
