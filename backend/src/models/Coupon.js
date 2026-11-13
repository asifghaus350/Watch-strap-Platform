const mongoose = require("mongoose");

const { DISCOUNT_TYPES } = require("../constants/enums");

const paise = {
  type: Number,
  min: 0,
  validate: {
    validator: (value) => value === null || value === undefined || Number.isInteger(value),
    message: "Amounts must be whole paise (integers)",
  },
};

const wholeNumber = {
  type: Number,
  min: 1,
  default: null,
  validate: {
    validator: (value) => value === null || Number.isInteger(value),
    message: "Limits must be whole numbers",
  },
};

/**
 * A discount code entered at checkout. At most one coupon applies to an
 * order. Whether it can be used is decided by the coupon service.
 */
const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      match: /^[A-Z0-9_-]{3,30}$/,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    discountType: {
      type: String,
      enum: DISCOUNT_TYPES,
      required: true,
    },

    /**
     * percentage: whole percent from 1 to 100
     * fixed:      paise
     */
    discountValue: {
      type: Number,
      required: true,
      min: 1,
      validate: [
        {
          validator: Number.isInteger,
          message: "discountValue must be a whole number",
        },
        {
          validator: function (value) {
            return this.discountType !== "percentage" || value <= 100;
          },
          message: "A percentage discount cannot exceed 100",
        },
      ],
    },

    // Subtotal (paise) the cart must reach before the coupon applies.
    // What the coupon is for (M11 Part 4): straps, watches or both. Offers
    // saved before watches were sold have none and count as straps.
    appliesTo: { type: String, enum: ["straps", "watches", "both"], default: "straps" },
    minimumOrderValue: {
      ...paise,
      default: 0,
    },

    // Upper limit (paise) on a percentage discount. null = no cap.
    maximumDiscount: {
      ...paise,
      default: null,
    },

    // Total redemptions allowed across all customers. null = unlimited.
    usageLimit: wholeNumber,

    // Redemptions allowed per customer. null = unlimited.
    perUserLimit: wholeNumber,

    // Server-maintained: incremented when an order uses the coupon.
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    startAt: {
      type: Date,
      default: null,
    },

    endAt: {
      type: Date,
      default: null,
      validate: {
        validator: function (value) {
          return !value || !this.startAt || value > this.startAt;
        },
        message: "endAt must be after startAt",
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Listed under "Offers available" on product pages and at checkout
    // (2026-11-14). Off: a private code the store hands out itself.
    showOnSite: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// The admin coupons list: newest first.
couponSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Coupon", couponSchema);
