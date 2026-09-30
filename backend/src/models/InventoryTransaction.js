const mongoose = require("mongoose");

const { INVENTORY_TXN_TYPES } = require("../constants/enums");

/**
 * Append-only stock ledger: one row per stock change. Rows are never
 * edited; a mistake is corrected with a new adjustment.
 */
const inventoryTransactionSchema = new mongoose.Schema(
  {
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      required: true,
    },

    type: {
      type: String,
      enum: INVENTORY_TXN_TYPES,
      required: true,
    },

    // Signed: negative for a sale, positive for a restock or cancellation.
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isInteger(value) && value !== 0,
        message: "quantity must be a non-zero whole number",
      },
    },

    previousStock: {
      type: Number,
      required: true,
      min: 0,
    },

    newStock: {
      type: Number,
      required: true,
      min: 0,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    // The order behind a sale, cancellation or return.
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    // null for changes made by a customer's checkout
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

inventoryTransactionSchema.index({ variantId: 1, createdAt: -1 });

module.exports = mongoose.model("InventoryTransaction", inventoryTransactionSchema);
