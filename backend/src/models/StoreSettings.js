const mongoose = require("mongoose");

const { HOMEPAGE_SECTION_TYPES, REBORN_HOME_SECTION_TYPES } = require("../constants/enums");

const paise = (max) => ({
  type: Number,
  min: 0,
  max,
  validate: { validator: Number.isInteger, message: "Amounts must be whole paise (integers)" },
});

/** A homepage section; `types` are the ones that homepage knows how to draw. */
const sectionSchemaFor = (types) => new mongoose.Schema(
  {
    type: { type: String, enum: types, required: true },
    title: { type: String, trim: true, maxlength: 120, required: true },
    eyebrow: { type: String, trim: true, maxlength: 60, default: "" },
    order: { type: Number, min: 0, required: true },
    isVisible: { type: Boolean, default: true },
    // Product sections only: how many products to show.
    limit: { type: Number, min: 4, max: 12 },
    // The hero only: a photo for its right side ("" draws the store's own illustration).
    image: { type: String, trim: true, default: undefined },
    // Watch Reborn sections: a sentence under the heading.
    text: { type: String, trim: true, maxlength: 300, default: undefined },
    // Watch Reborn "conditions" only: the New card's photo, then the Vintage card's ("" for none).
    images: { type: [String], default: undefined },
  },
  { _id: false }
);

/**
 * The store's own settings, kept in a single document (key "store").
 * Read through the settings service, which fills in defaults for anything
 * an admin has not saved yet.
 */
const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: "store", unique: true, immutable: true },

    storeName: { type: String, trim: true, minlength: 2, maxlength: 60 },
    tagline: { type: String, trim: true, maxlength: 120 },
    rebornFooterImage: { type: String, trim: true, maxlength: 500 },
    supportEmail: { type: String, trim: true, lowercase: true, maxlength: 120 },
    alertEmail: { type: String, trim: true, lowercase: true, maxlength: 120 },
    alertNewOrders: { type: Boolean },
    alertLowStock: { type: Boolean },
    cartReminders: { type: Boolean },
    autoPublishReviews: { type: Boolean },
    confirmEmails: { type: Boolean },
    cartReminderHours: { type: Number, min: 1, max: 72 },
    supportPhone: { type: String, trim: true, maxlength: 20 },
    supportHours: { type: String, trim: true, maxlength: 80 },
    whatsappNumber: { type: String, trim: true, match: /^$|^[6-9]\d{9}$/ },
    businessHours: { type: String, trim: true, maxlength: 80 },

    announcement: {
      isVisible: { type: Boolean },
      messages: {
        type: [{ type: String, trim: true, maxlength: 120 }],
        validate: { validator: (list) => list.length <= 3, message: "Up to 3 announcement messages" },
      },
    },

    freeShippingThreshold: paise(10000000),
    shippingFee: paise(100000),
    newArrivalDays: { type: Number, min: 1, max: 365 },

    // Selling rules and the GST invoice (M11 Part 4).
    codLimit: paise(10000000),
    vintageHoldMinutes: { type: Number, min: 5, max: 60 },
    returnDaysStrap: { type: Number, min: 0, max: 30 },
    returnDaysWatch: { type: Number, min: 0, max: 30 },
    returnHoursVintage: { type: Number, min: 0, max: 168 },
    legalName: { type: String, trim: true, maxlength: 120 },
    gstin: { type: String, trim: true, uppercase: true, match: /^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/ },
    sellerAddress: { type: String, trim: true, maxlength: 300 },
    sellerState: { type: String, trim: true, maxlength: 40 },
    hsnStrap: { type: String, trim: true, match: /^\d{4,8}$/ },
    hsnWatch: { type: String, trim: true, match: /^\d{4,8}$/ },
    gstRateStrap: { type: Number, enum: [0, 5, 12, 18, 28] },
    gstRateWatch: { type: Number, enum: [0, 5, 12, 18, 28] },

    social: {
      instagram: { type: String, trim: true, maxlength: 200 },
      facebook: { type: String, trim: true, maxlength: 200 },
      x: { type: String, trim: true, maxlength: 200 },
      youtube: { type: String, trim: true, maxlength: 200 },
    },

    homepageSections: { type: [sectionSchemaFor(HOMEPAGE_SECTION_TYPES)], default: undefined },
    rebornHomeSections: { type: [sectionSchemaFor(REBORN_HOME_SECTION_TYPES)], default: undefined },

    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("StoreSettings", storeSettingsSchema);
