const mongoose = require("mongoose");

const { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_METHODS, COURIER_PROVIDERS } = require("../constants/enums");

/**
 * What was bought, copied at checkout. Never re-read from the catalog, so
 * later price or name changes do not rewrite order history.
 */
const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductVariant", required: true },
    productName: { type: String, required: true },
    productSlug: { type: String },
    // Watch Reborn (M11): a strap or a watch (older orders: strap).
    kind: { type: String, enum: ["strap", "watch"], default: "strap" },
    // Watches: new or vintage (for the return window), and one serial number
    // per unit, entered by staff before the order ships (M11 Part 4).
    condition: { type: String, enum: ["new", "vintage", null], default: null },
    serialNumbers: { type: [{ type: String, trim: true, maxlength: 40 }], default: undefined },
    // e.g. "Tan · 20mm"
    variantName: { type: String },
    sku: { type: String, required: true },
    image: { type: String, default: null },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    // A free gift from a promotion: price 0, not counted as a sale.
    isGift: { type: Boolean, default: false },
    // Units that came back through a completed return request (partial returns).
    returnedQuantity: { type: Number, default: 0, min: 0 },
    attributes: {
      material: { type: String, default: null },
      colour: { type: String, default: null },
      lugWidth: { type: String, default: null },
      strapLength: { type: String, default: null },
    },
  },
  { _id: false }
);

// Order updates on WhatsApp: the number they go to (the delivery phone),
// or null when the customer did not ask for them or turned them off.
const whatsappSchema = new mongoose.Schema(
  {
    phone: { type: String, default: null },
    optedInAt: { type: Date, default: null },
  },
  { _id: false }
);

/**
 * The parcel (D43): the courier and its tracking number (AWB), typed in by
 * staff or booked through Shiprocket. Shown to the customer with a link to
 * follow it; Shiprocket's tracking webhook keeps lastStatus up to date.
 */
const shipmentSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: COURIER_PROVIDERS, default: "manual" },
    courier: { type: String, trim: true, maxlength: 80, default: null },
    awb: { type: String, trim: true, maxlength: 40, default: null },
    trackingUrl: { type: String, trim: true, maxlength: 300, default: null },
    // Shiprocket's own ids, for its dashboard and the webhook.
    shiprocketOrderId: { type: String, default: null },
    shiprocketShipmentId: { type: String, default: null },
    // The courier's latest word, e.g. "IN TRANSIT", and when it came.
    lastStatus: { type: String, trim: true, maxlength: 60, default: null },
    lastEventAt: { type: Date, default: null },
    bookedAt: { type: Date, default: null },
  },
  { _id: false }
);

// The delivery address as it was when the order was placed.
const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine1: { type: String, required: true },
    addressLine2: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, default: "India" },
  },
  { _id: false }
);

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    // null for changes made by the system (e.g. a verified payment)
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    // WS-YYMMDD-NNNN, e.g. WS-260930-0042
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Guest checkout (D44): the buyer's email. userId is then a guest user
    // made for this order. null for orders placed from an account.
    guestEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },

    items: {
      type: [orderItemSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "An order needs at least one item",
      },
    },

    shippingAddress: {
      type: shippingAddressSchema,
      required: true,
    },

    // All money in paise.
    // total = subtotal − promotionDiscount − discount + shippingFee + tax
    subtotal: { type: Number, required: true, min: 0 },
    // Taken off by automatic promotions, before the coupon.
    promotionDiscount: { type: Number, default: 0, min: 0 },
    // Taken off by the coupon.
    discount: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 }, // prices are GST-inclusive
    total: { type: Number, required: true, min: 0 },
    // Paid back through completed partial returns (a full return refunds `total` instead).
    refundedAmount: { type: Number, default: 0, min: 0 },

    couponCode: {
      type: String,
      default: null,
    },

    // The promotions that applied, as they were at checkout.
    promotions: {
      type: [
        new mongoose.Schema(
          {
            promotionId: { type: mongoose.Schema.Types.ObjectId, ref: "Promotion", required: true },
            title: { type: String, required: true },
            type: { type: String, required: true },
            discount: { type: Number, default: 0, min: 0 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },

    whatsapp: { type: whatsappSchema, default: () => ({}) },

    // null until the parcel is booked (D43).
    shipment: { type: shipmentSchema, default: null },

    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
    },

    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
    },

    statusHistory: [statusEventSchema],

    // When the store team was emailed about this new order (sent once).
    staffAlertedAt: { type: Date, default: null },

    // Optional delivery instructions from the customer.
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    /**
     * Sent by the client in the Idempotency-Key header. A retried checkout
     * with the same key returns this order instead of creating another.
     */
    idempotencyKey: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });
// Dashboard and sales reports by date
orderSchema.index({ createdAt: -1 });
// How often each promotion was used (admin promotions list).
orderSchema.index({ "promotions.promotionId": 1 });
// The courier webhook finds the order by its tracking number.
orderSchema.index({ "shipment.awb": 1 }, { partialFilterExpression: { "shipment.awb": { $type: "string" } } });
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
// A guest's retried checkout (each guest order has its own user, so the
// index above cannot see the retry); also finds a guest's earlier orders.
orderSchema.index(
  { guestEmail: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { guestEmail: { $type: "string" }, idempotencyKey: { $type: "string" } } }
);

module.exports = mongoose.model("Order", orderSchema);
