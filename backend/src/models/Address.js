const mongoose = require("mongoose");

/** A customer's saved delivery address. Only India is supported for now. */
const addressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    // 10-digit Indian mobile number, stored without +91 or spaces.
    phone: {
      type: String,
      required: true,
      match: /^[6-9]\d{9}$/,
    },

    addressLine1: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    addressLine2: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    // 6-digit Indian PIN code.
    postalCode: {
      type: String,
      required: true,
      match: /^[1-9]\d{5}$/,
    },

    country: {
      type: String,
      default: "India",
      enum: ["India"],
    },

    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

addressSchema.index({ userId: 1, isDefault: -1, createdAt: -1 });
// At most one default address per customer (address.service clears the old one first).
addressSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { isDefault: true }, name: "one_default_per_user" });

module.exports = mongoose.model("Address", addressSchema);
