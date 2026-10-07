const mongoose = require("mongoose");

const { FAQ_CATEGORIES } = require("../constants/enums");

/** A question and answer on the FAQ page. */
const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 200 },
    // Same light formatting as CMS pages.
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    category: { type: String, enum: FAQ_CATEGORIES, required: true },
    sortOrder: { type: Number, min: 0, max: 1000, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// The FAQ page: active questions, by category and order.
faqSchema.index({ isActive: 1, category: 1, sortOrder: 1 });

module.exports = mongoose.model("Faq", faqSchema);
