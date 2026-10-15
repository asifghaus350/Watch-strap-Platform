const mongoose = require("mongoose");

const { CMS_STATUSES, PAGE_PLACEMENTS } = require("../constants/enums");

/**
 * A content page such as About us, a fitting guide or a policy. The body is
 * plain text with light formatting (## headings, - lists, **bold**,
 * [links](/path)) that the storefront renders without raw HTML.
 */
const cmsPageSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 80 },
    // One or two lines for search results and the top of the page.
    summary: { type: String, trim: true, maxlength: 200, default: "" },
    // For search engines and link previews; the summary is used when empty.
    seoDescription: { type: String, trim: true, maxlength: 160, default: "" },
    shareImage: { type: String, trim: true, default: null },
    body: { type: String, required: true, maxlength: 20000 },
    status: { type: String, enum: CMS_STATUSES, default: "draft" },
    placement: { type: String, enum: PAGE_PLACEMENTS, default: "hidden" },
    sortOrder: { type: Number, min: 0, max: 1000, default: 0 },
    publishedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// Footer links and the public list: published pages by placement and order.
cmsPageSchema.index({ status: 1, placement: 1, sortOrder: 1 });

module.exports = mongoose.model("CmsPage", cmsPageSchema);
