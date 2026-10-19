const mongoose = require("mongoose");

const { HOMEPAGE_SECTION_TYPES } = require("../constants/enums");

const paise = (max) => ({
  type: Number,
  min: 0,
  max,
  validate: { validator: Number.isInteger, message: "Amounts must be whole paise (integers)" },
});

const sectionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: HOMEPAGE_SECTION_TYPES, required: true },
    title: { type: String, trim: true, maxlength: 120, required: true },
    eyebrow: { type: String, trim: true, maxlength: 60, default: "" },
    order: { type: Number, min: 0, required: true },
    isVisible: { type: Boolean, default: true },
    // Product sections only: how many products to show.
    limit: { type: Number, min: 4, max: 12 },
    // The hero only: a photo for its right side ("" draws the store's own illustration).
    image: { type: String, trim: true, default: undefined },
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
    supportEmail: { type: String, trim: true, lowercase: true, maxlength: 120 },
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

    social: {
      instagram: { type: String, trim: true, maxlength: 200 },
      facebook: { type: String, trim: true, maxlength: 200 },
      x: { type: String, trim: true, maxlength: 200 },
      youtube: { type: String, trim: true, maxlength: 200 },
    },

    homepageSections: { type: [sectionSchema], default: undefined },

    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("StoreSettings", storeSettingsSchema);
