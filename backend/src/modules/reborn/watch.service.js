const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const WatchMaker = require("../../models/WatchMaker");
const WatchModel = require("../../models/WatchModel");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");
const { CASE_INSENSITIVE } = require("../../utils/collation");
const { escapeRegex } = require("../../utils/regex");
const { WATCHES } = require("../../utils/productKind");
const variantService = require("../catalog/productVariant.service");
const { soldDates } = require("./listing.service");

/**
 * Watch Reborn (M11), the back office: watches are products of kind
 * "watch" with their specifications in `product.watch`, and one variant per
 * dial colour (a vintage watch has exactly one variant, one piece).
 * Variants go through the catalog's variant service, so stock always moves
 * through the inventory ledger.
 */

const POPULATE = [
  { path: "watch.makerId", select: "name slug isAuthorised" },
  { path: "watch.lugWidthId", select: "value unit label" },
  { path: "watch.watchModelId", select: "name slug" },
];

/** Drops undefined values (fields not sent) so a partial update never blanks a field. */
const defined = (object) =>
  Object.fromEntries(
    Object.entries(object || {})
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date) ? defined(value) : value])
  );

const findWatch = async (id) => {
  const product = await Product.findOne({ _id: id, ...WATCHES });
  if (!product) throw new AppError("Watch not found", 404);
  return product;
};

const assertUnique = async ({ name, slug }, excludeId) => {
  const conditions = [name && { name }, slug && { slug }].filter(Boolean);
  if (!conditions.length) return;
  const query = { $or: conditions, ...(excludeId ? { _id: { $ne: excludeId } } : {}) };
  if (await Product.exists(query).collation(CASE_INSENSITIVE)) {
    throw new AppError("A product with the same name or address already exists", 409);
  }
};

const assertReferences = async (watch = {}) => {
  const checks = [
    [watch.makerId, WatchMaker, "brand"],
    [watch.watchModelId, WatchModel, "watch model"],
    [watch.lugWidthId, LugWidth, "lug width"],
  ];
  for (const [id, Model, label] of checks) {
    if (id && !(await Model.exists({ _id: id }))) throw new AppError(`Choose a valid ${label}`, 400);
  }
};

const assertVintageReport = (condition, watch) => {
  if (condition === "vintage" && !watch?.vintage?.grade) throw new AppError("A vintage watch needs its condition grade", 400);
};

const createWatch = async ({ condition, watch, ...fields }) => {
  await assertUnique(fields);
  await assertReferences(watch);
  assertVintageReport(condition, watch);
  const product = await Product.create({
    ...defined(fields),
    kind: "watch",
    condition,
    categoryIds: [],
    watch: { ...defined(watch), vintage: condition === "vintage" ? defined(watch.vintage) : null },
  });
  return getWatch(product._id);
};

const updateWatch = async (id, { watch, ...fields }) => {
  const product = await findWatch(id);
  await assertUnique(fields, id);
  await assertReferences(watch);
  // No watch photos is fine while a dial colour has its own.
  if (Array.isArray(fields.images) && fields.images.length === 0) {
    const dialPhoto = await ProductVariant.exists({ productId: id, isActive: true, "images.0": { $exists: true } });
    if (!dialPhoto) throw new AppError("Add a photo here, or on at least one dial colour", 400);
  }

  Object.assign(product, defined(fields));
  if (watch) {
    const { vintage, ...specs } = defined(watch);
    const current = product.watch.toObject();
    product.watch = {
      ...current,
      ...specs,
      vintage: product.condition === "vintage" ? { ...(current.vintage || {}), ...(vintage || {}) } : null,
    };
  }
  await product.save();
  return getWatch(id);
};

const setWatchStatus = async (id, isActive) => {
  const product = await findWatch(id);
  product.isActive = isActive;
  await product.save();
  return getWatch(id);
};

/** The editor: the watch, its maker and every variant (inactive ones too). */
const getWatch = async (id) => {
  const product = await Product.findOne({ _id: id, ...WATCHES }).populate(POPULATE).lean();
  if (!product) throw new AppError("Watch not found", 404);
  product.variants = await ProductVariant.find({ productId: product._id }).sort({ createdAt: 1 }).lean();
  // A vintage piece at stock 0 is "Sold" only after a sale; else it was taken off sale by hand.
  if (product.condition === "vintage") {
    const sold = await soldDates(product.variants.filter((variant) => variant.stock === 0).map((variant) => variant._id));
    for (const variant of product.variants) variant.sold = sold.has(String(variant._id));
  }
  return product;
};

/** The admin list: newest first, with stock and price per watch. */
const listWatches = async ({ condition, makerId, search, isActive, page = 1, limit = 20 }) => {
  const filter = { ...WATCHES };
  if (condition) filter.condition = condition;
  if (makerId) filter["watch.makerId"] = makerId;
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: pattern }, { "watch.referenceNumber": pattern }];
  }

  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("name slug images condition isActive minPrice maxPrice watch.makerId watch.referenceNumber watch.gender watch.vintage.grade createdAt")
      .populate({ path: "watch.makerId", select: "name slug" })
      .lean(),
    Product.countDocuments(filter),
  ]);

  const stock = await ProductVariant.aggregate([
    { $match: { productId: { $in: items.map((item) => item._id) }, isActive: true } },
    {
      $group: {
        _id: "$productId",
        stock: { $sum: "$stock" },
        variants: { $sum: 1 },
        ids: { $push: "$_id" },
        photos: { $push: { $arrayElemAt: ["$images", 0] } },
      },
    },
  ]);
  const byId = new Map(stock.map((row) => [String(row._id), row]));
  // Vintage pieces at stock 0: sold (a sale in the ledger), or taken off sale by hand.
  const soldOut = items.filter((item) => item.condition === "vintage" && !byId.get(String(item._id))?.stock);
  const sold = await soldDates(soldOut.flatMap((item) => byId.get(String(item._id))?.ids || []));
  const wasSold = (item) => (byId.get(String(item._id))?.ids || []).some((id) => sold.has(String(id)));

  return {
    items: items.map((item) => ({
      _id: item._id,
      name: item.name,
      slug: item.slug,
      image: item.images?.[0] ?? byId.get(String(item._id))?.photos?.find(Boolean) ?? null,
      condition: item.condition,
      isActive: item.isActive,
      maker: item.watch?.makerId ?? null,
      referenceNumber: item.watch?.referenceNumber ?? "",
      gender: item.watch?.gender ?? null,
      grade: item.watch?.vintage?.grade ?? null,
      fromPrice: item.minPrice,
      stock: byId.get(String(item._id))?.stock ?? 0,
      variantCount: byId.get(String(item._id))?.variants ?? 0,
      sold: item.condition === "vintage" && wasSold(item),
      createdAt: item.createdAt,
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

/** A vintage watch is one piece: one variant, stock 0 or 1. */
const assertVintageStock = (product, stock) => {
  if (product.condition === "vintage" && stock !== undefined && stock > 1) {
    throw new AppError("A vintage watch is a single piece: stock can only be 0 or 1", 400);
  }
};

const addVariant = async (watchId, data, { performedBy } = {}) => {
  const product = await findWatch(watchId);
  if (product.condition === "vintage" && (await ProductVariant.exists({ productId: product._id }))) {
    throw new AppError("A vintage watch has one piece only; edit its existing listing", 400);
  }
  assertVintageStock(product, data.stock);
  await variantService.createProductVariant(
    { ...data, productId: product._id, lowStockThreshold: data.lowStockThreshold ?? (product.condition === "vintage" ? 0 : 2) },
    { performedBy, kind: "watch" }
  );
  return getWatch(watchId);
};

const updateVariant = async (variantId, data, { performedBy } = {}) => {
  const variant = await ProductVariant.findById(variantId).lean();
  if (!variant || variant.productKind !== "watch") throw new AppError("Watch variant not found", 404);
  const product = await findWatch(variant.productId);
  assertVintageStock(product, data.stock);
  await variantService.updateProductVariant(variantId, data, { performedBy, kind: "watch" });
  return getWatch(product._id);
};

const setVariantStatus = async (variantId, isActive) => {
  const variant = await variantService.setProductVariantStatus(variantId, isActive, { kind: "watch" });
  return getWatch(variant.productId);
};

module.exports = {
  createWatch,
  updateWatch,
  setWatchStatus,
  getWatch,
  listWatches,
  addVariant,
  updateVariant,
  setVariantStatus,
};
