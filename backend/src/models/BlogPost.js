const mongoose = require("mongoose");

const { CMS_STATUSES } = require("../constants/enums");

/** A blog post. The body uses the same light formatting as CMS pages. */
const blogPostSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 100 },
    excerpt: { type: String, trim: true, maxlength: 300, default: "" },
    // For search engines and link previews; the excerpt is used when empty.
    seoDescription: { type: String, trim: true, maxlength: 160, default: "" },
    body: { type: String, required: true, maxlength: 30000 },
    coverImage: { type: String, trim: true, default: null },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
      validate: { validator: (list) => list.length <= 8, message: "Up to 8 tags" },
      default: [],
    },
    status: { type: String, enum: CMS_STATUSES, default: "draft" },
    // A published post with a date in the future is scheduled: it appears on that date.
    publishedAt: { type: Date, default: null },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Shown on the post; copied from the author when the post is created.
    authorName: { type: String, trim: true, maxlength: 80 },
    // Words / 200, at least 1.
    readingMinutes: { type: Number, min: 1, default: 1 },
  },
  { timestamps: true }
);

// The public list, newest first; a tag's posts.
blogPostSchema.index({ status: 1, publishedAt: -1 });
blogPostSchema.index({ tags: 1, status: 1, publishedAt: -1 });

blogPostSchema.pre("validate", function setReadingTime() {
  const words = (this.body || "").trim().split(/\s+/).filter(Boolean).length;
  this.readingMinutes = Math.max(1, Math.round(words / 200));
});

module.exports = mongoose.model("BlogPost", blogPostSchema);
