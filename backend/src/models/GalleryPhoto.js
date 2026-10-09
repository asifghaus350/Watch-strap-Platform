const mongoose = require("mongoose");

const { GALLERY_STATUSES } = require("../constants/enums");

/**
 * A customer's photo of their strap for the gallery page. Shown publicly
 * only once an admin approves it.
 */
const galleryPhotoSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // An uploaded image (our /uploads/ or our Cloudinary account).
    image: { type: String, required: true, trim: true },
    caption: { type: String, trim: true, maxlength: 200, default: "" },
    // The watch it is on, in the customer's words: "Seiko Presage".
    watchName: { type: String, trim: true, maxlength: 80, default: "" },
    // The strap, when the customer picks one of the straps they bought.
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    status: { type: String, enum: GALLERY_STATUSES, default: "pending" },
    // Why a photo was rejected; the customer sees it.
    moderationNote: { type: String, trim: true, maxlength: 300, default: null },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    moderatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// The public gallery (approved, newest first, optionally one strap) and the moderation queue.
galleryPhotoSchema.index({ status: 1, createdAt: -1 });
galleryPhotoSchema.index({ productId: 1, status: 1, createdAt: -1 });
// "My photos" and the pending limit per customer.
galleryPhotoSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("GalleryPhoto", galleryPhotoSchema);
