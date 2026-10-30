const Bundle = require("../../models/Bundle");
const Order = require("../../models/Order");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const { getProductById } = require("../catalog/product.service");
const { variantPhotos, photoOf } = require("../catalog/productPhoto");
const { formatRupees } = require("../../utils/money");
const { escapeRegex } = require("../../utils/regex");
const { STRAPS } = require("../../utils/productKind");

/**
 * Sets: a few straps sold together for one price. The storefront lists the
 * live ones; the cart prices them through the promotion engine
 * (getLiveSets turns each into an offer of type "set").
 */

const PRODUCT_FIELDS = "name slug images minPrice maxPrice isActive";

/** Sets that can be bought at `now`. */
const liveFilter = (now = new Date()) => ({
  isActive: true,
  $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }],
});

/** off | scheduled | live | ended, for the admin list. */
const stateOf = (bundle, now = new Date()) => {
  if (!bundle.isActive) return "off";
  if (bundle.startAt && bundle.startAt > now) return "scheduled";
  if (bundle.endAt && bundle.endAt <= now) return "ended";
  return "live";
};

/** A set is shown and priced only while every one of its straps is on sale. */
const allActive = (bundle) => bundle.productIds.length > 1 && bundle.productIds.every((product) => product && product.isActive);

/** What buying one cheapest strap of each product costs, and what the set saves on that. */
const pricesOf = (bundle, products) => {
  const separately = products.reduce((sum, product) => sum + (product.minPrice ?? 0), 0);
  return { separately, saving: Math.max(0, separately - bundle.price) };
};

const loadLive = (filter = {}) =>
  Bundle.find({ ...liveFilter(), ...filter })
    .sort({ sortOrder: 1, createdAt: 1 })
    .populate("productIds", PRODUCT_FIELDS)
    .lean();

/** Live sets as promotion-engine offers (cart, quote and order pricing). */
const getLiveSets = async () =>
  (await loadLive()).filter(allActive).map((bundle) => ({
    _id: bundle._id,
    title: bundle.name,
    type: "set",
    priority: bundle.sortOrder,
    minSubtotal: 0,
    scope: { productIds: bundle.productIds.map((product) => product._id) },
    setPrice: bundle.price,
    productNames: Object.fromEntries(bundle.productIds.map((product) => [String(product._id), product.name])),
  }));

const cardOf = (bundle, photos) => ({
  _id: bundle._id,
  name: bundle.name,
  slug: bundle.slug,
  description: bundle.description,
  image: bundle.image,
  price: bundle.price,
  endAt: bundle.endAt,
  products: bundle.productIds.map((product) => ({
    _id: product._id,
    name: product.name,
    slug: product.slug,
    image: photoOf(product, photos),
    minPrice: product.minPrice,
    maxPrice: product.maxPrice,
  })),
  ...pricesOf(bundle, bundle.productIds),
});

// Photos of the set's straps that keep theirs on their colours only.
const photosFor = (bundles) =>
  variantPhotos(bundles.flatMap((bundle) => bundle.productIds.filter((product) => !product.images?.length).map((product) => product._id)));

/** The sets page, or the sets that include one product (its product page). */
const listLiveBundles = async ({ productId } = {}) => {
  const bundles = (await loadLive(productId ? { productIds: productId } : {})).filter(allActive);
  const photos = await photosFor(bundles);
  return bundles.map((bundle) => cardOf(bundle, photos));
};

/** One live set with each strap's sizes and colours, for picking them. */
const getBundleBySlug = async (slug) => {
  const [bundle] = await loadLive({ slug });
  if (!bundle || !allActive(bundle)) throw new AppError("Set not found", 404);

  const [products, photos] = await Promise.all([
    Promise.all(bundle.productIds.map((product) => getProductById(product._id))),
    photosFor([bundle]),
  ]);
  return { ...cardOf(bundle, photos), products: products.map((product) => ({ ...product, image: photoOf(product, photos) })) };
};

/* ---------- Admin ---------- */

/** Orders and money each set has given, from orders that were not cancelled. */
const usageFor = async (bundleIds) => {
  if (!bundleIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { "promotions.promotionId": { $in: bundleIds }, orderStatus: { $ne: "cancelled" } } },
    { $unwind: "$promotions" },
    { $match: { "promotions.promotionId": { $in: bundleIds }, "promotions.type": "set" } },
    { $group: { _id: "$promotions.promotionId", orders: { $sum: 1 }, discount: { $sum: "$promotions.discount" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), { orders: row.orders, discount: row.discount }]));
};

const withAdminFields = (bundle, usage, now) => ({
  ...bundle,
  products: bundle.productIds.map((product) => ({ _id: product._id, name: product.name, slug: product.slug, isActive: product.isActive, minPrice: product.minPrice })),
  productIds: bundle.productIds.map((product) => product._id),
  ...pricesOf(bundle, bundle.productIds),
  state: stateOf(bundle, now),
  usage: usage.get(String(bundle._id)) ?? { orders: 0, discount: 0 },
});

const listBundles = async ({ search, state, page = 1, limit = 20 }) => {
  const now = new Date();
  const filter = {};
  if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };
  if (state === "off") filter.isActive = false;
  if (state === "live") Object.assign(filter, liveFilter(now));
  if (state === "scheduled") Object.assign(filter, { isActive: true, startAt: { $gt: now } });
  if (state === "ended") Object.assign(filter, { isActive: true, endAt: { $lte: now } });

  const [docs, total] = await Promise.all([
    Bundle.find(filter)
      .sort({ isActive: -1, sortOrder: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("productIds", PRODUCT_FIELDS)
      .lean(),
    Bundle.countDocuments(filter),
  ]);
  const usage = await usageFor(docs.map((doc) => doc._id));
  return { items: docs.map((doc) => withAdminFields(doc, usage, now)), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const getBundle = async (id) => {
  const bundle = await Bundle.findById(id).populate("productIds", PRODUCT_FIELDS).lean();
  if (!bundle) throw new AppError("Set not found", 404);
  return withAdminFields(bundle, await usageFor([bundle._id]), new Date());
};

/**
 * Checks a set before saving: a free address, 2 to 4 different straps that
 * exist and can be priced, and a price below buying them separately.
 */
const checkBundle = async (data, excludeId) => {
  if (data.startAt && data.endAt && new Date(data.endAt) <= new Date(data.startAt)) {
    throw new AppError("The end date must be after the start date", 400);
  }
  if (await Bundle.exists({ slug: data.slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    throw new AppError("Another set already uses this address", 409);
  }

  const ids = data.productIds.map(String);
  if (new Set(ids).size !== ids.length) throw new AppError("A strap can be in the set only once", 400);
  if (ids.length < 2 || ids.length > 4) throw new AppError("A set needs 2 to 4 straps", 400);

  const products = await Product.find({ _id: { $in: ids }, ...STRAPS }).select("name minPrice").lean();
  if (products.length !== ids.length) throw new AppError("A strap in the set was not found", 400);
  const unpriced = products.find((product) => product.minPrice === null || product.minPrice === undefined);
  if (unpriced) throw new AppError(`${unpriced.name} has no sizes on sale yet`, 400);

  const separately = products.reduce((sum, product) => sum + product.minPrice, 0);
  if (data.price >= separately) {
    throw new AppError(`The set price must be below buying the straps separately (from ${formatRupees(separately)})`, 400);
  }
};

const findOrThrow = async (id) => {
  const bundle = await Bundle.findById(id);
  if (!bundle) throw new AppError("Set not found", 404);
  return bundle;
};

const createBundle = async (data, adminId) => {
  await checkBundle(data);
  const bundle = await Bundle.create({ ...data, createdBy: adminId });
  return getBundle(bundle._id);
};

const updateBundle = async (id, data) => {
  const bundle = await findOrThrow(id);
  const merged = { ...bundle.toObject(), ...data };
  await checkBundle(merged, id);
  bundle.set(data);
  await bundle.save();
  return getBundle(id);
};

const setBundleStatus = async (id, isActive) => {
  const bundle = await findOrThrow(id);
  bundle.isActive = isActive;
  await bundle.save();
  return getBundle(id);
};

/** Orders keep the set's name and saving, so deleting a set never changes them. */
const deleteBundle = async (id) => {
  const bundle = await findOrThrow(id);
  await bundle.deleteOne();
  return { _id: bundle._id, name: bundle.name };
};

module.exports = {
  getLiveSets,
  listLiveBundles,
  getBundleBySlug,
  listBundles,
  getBundle,
  createBundle,
  updateBundle,
  setBundleStatus,
  deleteBundle,
  stateOf,
};
