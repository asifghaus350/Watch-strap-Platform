const mongoose = require("mongoose");

const Review = require("../../models/Review");
const Order = require("../../models/Order");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const { DELETED_NAME } = require("../auth/accountDeletion.service");
const { getSettings } = require("../settings/settings.service");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "Asha Rao" → "Asha R." — reviews show a first name and an initial only. */
const publicName = (name = "") => {
  // A closed account (customer item 7) keeps its reviews without a name.
  if (name === DELETED_NAME) return "Verified buyer";
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first || "Customer";
};

/**
 * Recalculates a product's rating from its approved reviews only. Runs
 * after every change that can move a review in or out of "approved".
 */
const refreshProductRating = async (productId) => {
  const [summary] = await Review.aggregate([
    { $match: { productId: new mongoose.Types.ObjectId(String(productId)), status: "approved" } },
    { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);

  await Product.updateOne(
    { _id: productId },
    {
      ratingAvg: summary ? Math.round(summary.average * 10) / 10 : 0,
      ratingCount: summary ? summary.count : 0,
    }
  );
};

/**
 * A customer reviews one item of one of their own delivered orders. With
 * Store settings' autoPublishReviews (default on) it goes live at once and
 * staff can still hide it later; otherwise it waits for moderation.
 */
const createReview = async (userId, { orderId, variantId, rating, title, content, images = [] }) => {
  const order = await Order.findById(orderId).select("userId orderStatus items").lean();

  // Someone else's order (or none) gets the same answer, so ids reveal nothing.
  if (!order || String(order.userId) !== String(userId)) {
    throw new AppError("You can only review straps from your own orders", 403);
  }

  if (order.orderStatus !== "delivered") {
    throw new AppError("You can review this strap once your order is delivered", 403);
  }

  const item = order.items.find((line) => String(line.variantId) === String(variantId));
  if (!item) {
    throw new AppError("This strap is not part of that order", 400);
  }

  if (await Review.exists({ userId, orderId, variantId })) {
    throw new AppError("You have already reviewed this strap from this order", 409);
  }

  const { autoPublishReviews } = await getSettings();
  try {
    const review = await Review.create({
      productId: item.productId,
      variantId,
      userId,
      orderId,
      variantName: item.variantName,
      rating,
      title,
      content,
      images,
      status: autoPublishReviews ? "approved" : "pending",
    });
    if (review.status === "approved") await refreshProductRating(item.productId);
    return review;
  } catch (error) {
    // Two submissions at once: the unique index lets only one through.
    if (error.code === 11000) throw new AppError("You have already reviewed this strap from this order", 409);
    throw error;
  }
};

/**
 * The author edits their review. With autoPublishReviews it stays (or
 * goes) live, except one staff rejected or hid, which goes back to moderation;
 * without it every edit goes back to moderation and leaves the page.
 */
const updateReview = async (userId, reviewId, changes) => {
  const review = await Review.findOne({ _id: reviewId, userId });
  if (!review) throw new AppError("Review not found", 404);

  const { autoPublishReviews } = await getSettings();
  const wasApproved = review.status === "approved";
  const status = autoPublishReviews && ["pending", "approved"].includes(review.status) ? "approved" : "pending";
  Object.assign(review, changes, { status, moderationNote: null, moderatedBy: null, moderatedAt: null });
  await review.save();

  if (wasApproved || status === "approved") await refreshProductRating(review.productId);
  return review;
};

/** The customer's own reviews, with the product, newest first. */
const listMyReviews = async (userId) =>
  Review.find({ userId })
    .sort({ createdAt: -1 })
    .populate({ path: "productId", select: "name slug images" })
    .lean();

const PUBLIC_SORTS = {
  newest: { createdAt: -1, _id: -1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

/**
 * Approved reviews of a product, plus the rating summary the product page
 * shows above them (average, count and how many of each star).
 */
const listProductReviews = async (productId, { sort = "newest", rating, page = 1, limit = 5 }) => {
  if (!(await Product.exists({ _id: productId, isActive: true }))) {
    throw new AppError("Product not found", 404);
  }

  const approved = { productId: new mongoose.Types.ObjectId(String(productId)), status: "approved" };
  const filter = rating ? { ...approved, rating } : approved;

  const [reviews, total, distributionRows] = await Promise.all([
    Review.find(filter)
      .sort(PUBLIC_SORTS[sort] || PUBLIC_SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .select("rating title content images variantName createdAt userId")
      .populate({ path: "userId", select: "name" })
      .lean(),
    Review.countDocuments(filter),
    Review.aggregate([{ $match: approved }, { $group: { _id: "$rating", count: { $sum: 1 } } }]),
  ]);

  const distribution = Object.fromEntries([5, 4, 3, 2, 1].map((stars) => [stars, distributionRows.find((row) => row._id === stars)?.count ?? 0]));
  const count = Object.values(distribution).reduce((sum, value) => sum + value, 0);
  const average = count ? Math.round((Object.entries(distribution).reduce((sum, [stars, value]) => sum + stars * value, 0) / count) * 10) / 10 : 0;

  return {
    summary: { average, count, distribution },
    items: reviews.map(({ userId: author, ...review }) => ({
      ...review,
      author: publicName(author?.name),
      verified: true,
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

/**
 * The homepage "What customers say" section: the store-wide rating from
 * approved reviews, and the latest good ones (4 or 5 stars) on live products.
 */
const storeHighlights = async ({ limit = 3 } = {}) => {
  const [stats] = await Review.aggregate([
    { $match: { status: "approved" } },
    { $group: { _id: null, count: { $sum: 1 }, stars: { $sum: "$rating" } } },
  ]);

  const recent = await Review.find({ status: "approved", rating: { $gte: 4 } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit * 3)
    .select("rating title content createdAt userId productId")
    .populate([
      { path: "userId", select: "name" },
      { path: "productId", select: "name slug isActive" },
    ])
    .lean();

  return {
    summary: {
      count: stats?.count ?? 0,
      average: stats ? Math.round((stats.stars / stats.count) * 10) / 10 : 0,
    },
    items: recent
      .filter((review) => review.productId?.isActive)
      .slice(0, limit)
      .map(({ userId: author, productId: product, ...review }) => ({
        ...review,
        author: publicName(author?.name),
        product: { name: product.name, slug: product.slug },
        verified: true,
      })),
  };
};

/* ---------- Admin ---------- */

/** The moderation queue: oldest pending first, or any status for review. */
const listReviews = async ({ status, rating, search, page = 1, limit = 20 }) => {
  const filter = {};
  if (status) filter.status = status;
  if (rating) filter.rating = rating;
  if (search) {
    const productIds = await Product.find({ name: new RegExp(escapeRegex(search.trim()), "i") }).distinct("_id");
    filter.productId = { $in: productIds };
  }

  const [items, total, pending] = await Promise.all([
    Review.find(filter)
      .sort(status === "pending" ? { createdAt: 1 } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate([
        { path: "productId", select: "name slug" },
        { path: "userId", select: "name email phone" },
        { path: "orderId", select: "orderNumber" },
        { path: "moderatedBy", select: "name" },
      ])
      .lean(),
    Review.countDocuments(filter),
    Review.countDocuments({ status: "pending" }),
  ]);

  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit), pending } };
};

/** Approve, reject or hide a review, then recalculate the product's rating. */
const setReviewStatus = async (reviewId, { status, note }, adminId) => {
  const review = await Review.findById(reviewId);
  if (!review) throw new AppError("Review not found", 404);

  review.status = status;
  review.moderationNote = status === "approved" ? null : note || null;
  review.moderatedBy = adminId;
  review.moderatedAt = new Date();
  await review.save();

  await refreshProductRating(review.productId);
  return review;
};

module.exports = {
  publicName,
  refreshProductRating,
  createReview,
  updateReview,
  listMyReviews,
  listProductReviews,
  storeHighlights,
  listReviews,
  setReviewStatus,
};
