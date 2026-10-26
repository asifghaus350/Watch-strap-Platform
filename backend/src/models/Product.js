const mongoose = require("mongoose");

const { CASE_INSENSITIVE } = require("../utils/collation");
const W = require("../constants/watches");

const enumOf = (list) => ({ type: String, enum: W.values(list) });

/**
 * A vintage watch's honest report (M11): the store's own words, never the
 * maker's. Every field is optional except the grade.
 */
const vintageSchema = new mongoose.Schema(
  {
    year: { type: Number, min: 1900, max: 2100, default: null },
    // When the exact year is unknown, e.g. "1970s".
    decade: { type: String, trim: true, maxlength: 20, default: null },
    grade: { ...enumOf(W.VINTAGE_GRADES), required: true },
    conditionReport: { type: String, trim: true, maxlength: 4000, default: "" },
    flawPhotos: {
      type: [new mongoose.Schema({ url: { type: String, required: true, trim: true }, caption: { type: String, trim: true, maxlength: 140 } }, { _id: false })],
      default: [],
    },
    boxAndPapers: { ...enumOf(W.BOX_AND_PAPERS), default: "none" },
    serviceHistory: { type: String, trim: true, maxlength: 500, default: "" },
    accuracy: { type: String, trim: true, maxlength: 80, default: "" },
    originalParts: { type: String, trim: true, maxlength: 500, default: "" },
    authenticatedBy: { type: String, trim: true, maxlength: 100, default: "" },
    certificateNumber: { type: String, trim: true, maxlength: 40, default: "" },
  },
  { _id: false }
);

/**
 * A watch's specifications (M11). Drives the Watch Reborn filters and the
 * specifications table; `lugWidthId` and `watchModelId` find the straps
 * that fit it.
 */
const watchSchema = new mongoose.Schema(
  {
    makerId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchMaker", required: true },
    watchModelId: { type: mongoose.Schema.Types.ObjectId, ref: "WatchModel", default: null },
    referenceNumber: { type: String, trim: true, uppercase: true, maxlength: 40, default: "" },
    gender: { ...enumOf(W.WATCH_GENDERS), required: true },
    occasions: { type: [{ type: String, enum: W.values(W.WATCH_OCCASIONS) }], default: [] },
    collectionName: { type: String, trim: true, maxlength: 60, default: "" },
    movement: { ...enumOf(W.WATCH_MOVEMENTS), required: true },
    displayType: { ...enumOf(W.WATCH_DISPLAY_TYPES), default: "analog" },
    functions: { type: [{ type: String, enum: W.values(W.WATCH_FUNCTIONS) }], default: [] },
    caseSizeMm: { type: Number, min: 10, max: 70, required: true },
    caseThicknessMm: { type: Number, min: 2, max: 30, default: null },
    dialShape: { ...enumOf(W.WATCH_DIAL_SHAPES), default: "round" },
    caseMaterial: { ...enumOf(W.WATCH_CASE_MATERIALS), default: "stainless-steel" },
    glass: { ...enumOf(W.WATCH_GLASS), default: "mineral" },
    strapMaterial: { ...enumOf(W.WATCH_STRAP_MATERIALS), required: true },
    strapColour: { type: String, trim: true, maxlength: 30, default: "" },
    lugWidthId: { type: mongoose.Schema.Types.ObjectId, ref: "LugWidth", default: null },
    waterResistanceM: { type: Number, min: 0, max: 2000, default: null },
    warrantyMonths: { type: Number, min: 0, max: 120, default: 0 },
    countryOfOrigin: { type: String, trim: true, maxlength: 60, default: "" },
    manufacturer: { type: String, trim: true, maxlength: 300, default: "" },
    // Vintage pieces only.
    vintage: { type: vintageSchema, default: null },
  },
  { _id: false }
);

/**
 * The marketing identity of a strap or, since M11, a watch (name, story,
 * images). Everything purchasable — SKU, price, stock, material, colour,
 * lug width or dial colour — lives on ProductVariant.
 */
const productSchema = new mongoose.Schema(
  {
    /**
     * strap (every product before M11) or watch. Products saved before
     * M11 have no kind: strap queries match `kind: { $ne: "watch" }`
     * (utils/productKind.js), never `kind: "strap"`.
     */
    kind: { type: String, enum: W.PRODUCT_KINDS, default: "strap" },
    // Watches only.
    condition: { type: String, enum: [...W.values(W.WATCH_CONDITIONS), null], default: null },
    watch: { type: watchSchema, default: null },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    shortDescription: {
      type: String,
      trim: true,
    },

    /**
     * Straps must include at least one category of type "strapType"
     * (enforced in the product service). Watches use `watch` instead.
     */
    categoryIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
      validate: {
        validator: function (ids) {
          return this.kind === "watch" || ids.length > 0;
        },
        message: "At least one category is required",
      },
    },

    collectionIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Collection",
      },
    ],

    images: {
      type: [{ type: String, trim: true }],
      // Straps need one; a watch may keep its photos on its dial colours
      // instead (the watch service checks that one exists somewhere).
      validate: {
        validator: function (images) {
          return images.length > 0 || this.kind === "watch";
        },
        message: "At least one product image is required",
      },
    },

    careInstructions: {
      type: String,
      trim: true,
    },

    warranty: {
      type: String,
      trim: true,
    },

    // Merchandising flags set by admins.
    isFeatured: {
      type: Boolean,
      default: false,
    },

    // Not `isNew`: that name is reserved by Mongoose for its insert/update flag.
    isNewArrival: {
      type: Boolean,
      default: false,
    },

    // Forces the product into "Best sellers" regardless of soldCount.
    bestSellerOverride: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    /*
     * Derived fields, recalculated by the service whenever a variant
     * changes. Never accepted from API requests.
     */
    minPrice: {
      type: Number, // paise, lowest active variant price
      default: null,
    },

    maxPrice: {
      type: Number, // paise, highest active variant price
      default: null,
    },

    onSale: {
      type: Boolean, // any active variant has compareAtPrice > price
      default: false,
    },

    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    soldCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ isActive: 1, categoryIds: 1 });
// Watch Reborn listings (M11): new or vintage, one maker.
productSchema.index({ kind: 1, condition: 1, isActive: 1 });
productSchema.index({ "watch.makerId": 1 }, { partialFilterExpression: { kind: "watch" } });

/** A watch has its specifications, a vintage watch its report; a strap neither. */
productSchema.pre("validate", function () {
  if (this.kind === "watch") {
    if (!this.watch) this.invalidate("watch", "A watch needs its specifications");
    if (!this.condition) this.invalidate("condition", "Choose new or vintage");
    if (this.condition === "vintage" && !this.watch?.vintage) this.invalidate("watch.vintage", "A vintage watch needs its condition report");
    if (this.condition === "new" && this.watch?.vintage) this.watch.vintage = null;
  } else {
    this.condition = null;
    this.watch = null;
  }
});
// No price, sold-count or date indexes: listings sort inside an aggregation
// on fields worked out after a $lookup, so no index could serve them (C32).

// One name per product, whatever the case ("Leather" and "leather" clash).
productSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

module.exports = mongoose.model("Product", productSchema);
