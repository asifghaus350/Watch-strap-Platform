const mongoose = require("mongoose");

const Promotion = require("../../models/Promotion");
const Order = require("../../models/Order");
const ProductVariant = require("../../models/ProductVariant");
const Category = require("../../models/Category");
const Collection = require("../../models/Collection");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const { escapeRegex } = require("../../utils/regex");

/** Settings each type needs; every other type-specific field is cleared. */
const TYPE_FIELDS = {
  second_item_discount: { required: ["percentOff"], optional: [] },
  buy_x_get_y: { required: ["buyQuantity", "getQuantity"], optional: ["percentOff"] },
  bundle: { required: ["bundleSize", "bundlePrice"], optional: [] },
  signup: { required: ["percentOff"], optional: ["maxDiscount"] },
  free_shipping: { required: [], optional: [] },
  free_gift: { required: ["giftVariantId"], optional: [] },
};
const SPECIFIC_FIELDS = ["percentOff", "buyQuantity", "getQuantity", "bundleSize", "bundlePrice", "maxDiscount", "giftVariantId"];

const LABELS = {
  percentOff: "Percent off",
  buyQuantity: "Buy quantity",
  getQuantity: "Get quantity",
  bundleSize: "Bundle size",
  bundlePrice: "Bundle price",
  giftVariantId: "Gift variant",
};

/** Offers that can apply at `now`. */
const liveFilter = (now = new Date()) => ({
  isActive: true,
  $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }],
});

/** Not used up: no total limit, or fewer uses than it. */
const notUsedUp = { $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] };

const getLivePromotions = (now) => Promotion.find({ ...liveFilter(now), ...notUsedUp }).lean();

/**
 * Ids of the offers this customer has already used as often as allowed
 * (orders that were not cancelled). A guest is known by their email (D44).
 */
const usedUpBy = async ({ userId, guestEmail } = {}, promotions) => {
  const limited = promotions.filter((promotion) => promotion.perCustomerLimit);
  if ((!userId && !guestEmail) || !limited.length) return new Set();
  const customer = guestEmail ? { guestEmail } : { userId: new mongoose.Types.ObjectId(String(userId)) };
  const rows = await Order.aggregate([
    { $match: { ...customer, orderStatus: { $ne: "cancelled" }, "promotions.promotionId": { $in: limited.map((promotion) => promotion._id) } } },
    { $unwind: "$promotions" },
    { $group: { _id: "$promotions.promotionId", orders: { $sum: 1 } } },
  ]);
  const used = new Map(rows.map((row) => [String(row._id), row.orders]));
  return new Set(limited.filter((promotion) => (used.get(String(promotion._id)) ?? 0) >= promotion.perCustomerLimit).map((promotion) => String(promotion._id)));
};

/**
 * Checkout takes one use of an offer the order got; refused when another
 * order took the last one meanwhile.
 */
const redeem = async ({ promotionId, title }) => {
  const result = await Promotion.updateOne({ _id: promotionId, ...notUsedUp }, { $inc: { usedCount: 1 } });
  if (result.modifiedCount === 0) throw new AppError(`The offer "${title}" has just run out. Please review your cart.`, 409);
};

/** Gives a use back (order cancelled, or checkout rolled back). */
const release = (promotionId) => Promotion.updateOne({ _id: promotionId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });

/** off | scheduled | live | ended, for the admin list. */
const stateOf = (promotion, now = new Date()) => {
  if (!promotion.isActive) return "off";
  if (promotion.startAt && promotion.startAt > now) return "scheduled";
  if (promotion.endAt && promotion.endAt <= now) return "ended";
  return "live";
};

/** Has this customer placed an order before (cancelled ones do not count)? */
const isFirstOrder = async (userId) =>
  !(await Order.exists({ userId, orderStatus: { $ne: "cancelled" } }));

/** Checks that the settings make sense together and point at real records. */
const checkPromotion = async (data) => {
  const errors = [];
  const fields = TYPE_FIELDS[data.type];

  for (const field of fields.required) {
    if (data[field] === null || data[field] === undefined) errors.push(`${LABELS[field]} is required for this type of offer`);
  }
  if (data.startAt && data.endAt && new Date(data.endAt) <= new Date(data.startAt)) {
    errors.push("The end date must be after the start date");
  }
  if (errors.length) throw new AppError(errors[0], 400);

  if (data.type === "free_gift") {
    const gift = await ProductVariant.findById(data.giftVariantId).populate("productId", "isActive").lean();
    if (!gift || !gift.isActive || !gift.productId?.isActive) throw new AppError("The gift variant was not found or is not active", 400);
  }

  const scope = data.scope || {};
  const checks = [
    [Category, scope.categoryIds, "category"],
    [Collection, scope.collectionIds, "collection"],
    [Product, scope.productIds, "product"],
  ];
  for (const [Model, list, label] of checks) {
    if (list?.length && (await Model.countDocuments({ _id: { $in: list } })) !== new Set(list.map(String)).size) {
      throw new AppError(`A ${label} in the offer's scope was not found`, 400);
    }
  }
};

/** Keeps only the settings the type uses. */
const normalise = (data) => {
  const { required, optional } = TYPE_FIELDS[data.type];
  for (const field of SPECIFIC_FIELDS) {
    if (![...required, ...optional].includes(field)) data[field] = null;
  }
  if (data.type === "buy_x_get_y" && !data.percentOff) data.percentOff = 100;
  return data;
};

const findOrThrow = async (id) => {
  const promotion = await Promotion.findById(id);
  if (!promotion) throw new AppError("Promotion not found", 404);
  return promotion;
};

/** Orders and money each offer has given, from orders that were not cancelled. */
const usageFor = async (promotionIds) => {
  if (!promotionIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { "promotions.promotionId": { $in: promotionIds }, orderStatus: { $ne: "cancelled" } } },
    { $unwind: "$promotions" },
    { $match: { "promotions.promotionId": { $in: promotionIds } } },
    { $group: { _id: "$promotions.promotionId", orders: { $sum: 1 }, discount: { $sum: "$promotions.discount" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), { orders: row.orders, discount: row.discount }]));
};

const GIFT_POPULATE = { path: "giftVariantId", select: "sku optionLabel productId", populate: { path: "productId", select: "name" } };

const listPromotions = async ({ search, type, state, page = 1, limit = 20 }) => {
  const now = new Date();
  const filter = {};
  if (search) filter.$or = [{ name: { $regex: escapeRegex(search), $options: "i" } }, { title: { $regex: escapeRegex(search), $options: "i" } }];
  if (type) filter.type = type;
  if (state === "off") filter.isActive = false;
  if (state === "live") Object.assign(filter, liveFilter(now));
  if (state === "scheduled") Object.assign(filter, { isActive: true, startAt: { $gt: now } });
  if (state === "ended") Object.assign(filter, { isActive: true, endAt: { $lte: now } });

  const [docs, total] = await Promise.all([
    Promotion.find(filter)
      .sort({ isActive: -1, priority: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(GIFT_POPULATE)
      .lean(),
    Promotion.countDocuments(filter),
  ]);
  const usage = await usageFor(docs.map((doc) => doc._id));

  const items = docs.map((doc) => ({
    ...doc,
    state: stateOf(doc, now),
    usage: usage.get(String(doc._id)) ?? { orders: 0, discount: 0 },
  }));
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const getPromotion = async (id) => {
  const promotion = await Promotion.findById(id).populate(GIFT_POPULATE).lean();
  if (!promotion) throw new AppError("Promotion not found", 404);
  return { ...promotion, state: stateOf(promotion), usage: (await usageFor([promotion._id])).get(String(promotion._id)) ?? { orders: 0, discount: 0 } };
};

const createPromotion = async (data, adminId) => {
  const clean = normalise({ minSubtotal: 0, ...data });
  await checkPromotion(clean);
  const promotion = await Promotion.create({ ...clean, createdBy: adminId });
  return getPromotion(promotion._id);
};

const updatePromotion = async (id, data) => {
  const promotion = await findOrThrow(id);
  const merged = normalise({ ...promotion.toObject(), ...data, scope: { ...promotion.toObject().scope, ...(data.scope || {}) } });
  await checkPromotion(merged);
  promotion.set(merged);
  await promotion.save();
  return getPromotion(id);
};

const setPromotionStatus = async (id, isActive) => {
  const promotion = await findOrThrow(id);
  promotion.isActive = isActive;
  await promotion.save();
  return getPromotion(id);
};

/**
 * What the storefront shows: offers live now, without internal fields.
 * Product pages match them against the product with the same scope rules
 * as the engine.
 */
const listLivePromotions = async () => {
  const docs = await Promotion.find({ ...liveFilter(), ...notUsedUp })
    .sort({ priority: 1, createdAt: 1 })
    .select("title description type appliesTo minSubtotal scope percentOff buyQuantity getQuantity bundleSize bundlePrice maxDiscount giftVariantId endAt")
    .lean();
  return docs;
};

module.exports = {
  getLivePromotions,
  usedUpBy,
  redeem,
  release,
  isFirstOrder,
  listPromotions,
  getPromotion,
  createPromotion,
  updatePromotion,
  setPromotionStatus,
  listLivePromotions,
  stateOf,
};
