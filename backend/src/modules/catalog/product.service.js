const mongoose = require("mongoose");

const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const Category = require("../../models/Category");
const Collection = require("../../models/Collection");
const AppError = require("../../errors/AppError");
const { CASE_INSENSITIVE } = require("../../utils/collation");

const POPULATE = [
  { path: "categoryIds", select: "name slug type" },
  { path: "collectionIds", select: "name slug" },
];

const uniqueIds = (ids) => [...new Set(ids.map(String))];

/**
 * Every category must exist and at least one must be a strap type,
 * because the strap type drives menus and filters.
 */
const validateCategories = async (categoryIds) => {
  if (!categoryIds) return;

  const ids = uniqueIds(categoryIds);
  const categories = await Category.find({ _id: { $in: ids } }).select("type").lean();

  if (categories.length !== ids.length) {
    throw new AppError("One or more provided category ids are invalid", 400);
  }

  if (!categories.some((category) => category.type === "strapType")) {
    throw new AppError("Products need at least one category of type strapType", 400);
  }
};

const validateCollections = async (collectionIds) => {
  if (!collectionIds || collectionIds.length === 0) return;

  const ids = uniqueIds(collectionIds);
  const count = await Collection.countDocuments({ _id: { $in: ids } });

  if (count !== ids.length) {
    throw new AppError("One or more provided collection ids are invalid", 400);
  }
};

const validateReferences = async ({ categoryIds, collectionIds }) => {
  await validateCategories(categoryIds);
  await validateCollections(collectionIds);
};

const assertUnique = async ({ name, slug }, excludeId) => {
  const conditions = [];
  if (name) conditions.push({ name });
  if (slug) conditions.push({ slug });
  if (conditions.length === 0) return;

  const query = { $or: conditions };
  if (excludeId) query._id = { $ne: excludeId };

  if (await Product.exists(query).collation(CASE_INSENSITIVE)) {
    throw new AppError("Product with the same name or slug already exists", 409);
  }
};

const findOrThrow = async (id) => {
  const product = await Product.findById(id);
  if (!product) throw new AppError("Product not found", 404);
  return product;
};

/**
 * Recalculates the product's derived price fields from its active variants:
 * minPrice / maxPrice (for "From ₹X" and price sorting) and onSale.
 * Called whenever a variant is created, updated or (de)activated.
 */
const refreshDerivedPricing = async (productId) => {
  const [summary] = await ProductVariant.aggregate([
    { $match: { productId: new mongoose.Types.ObjectId(String(productId)), isActive: true } },
    {
      $group: {
        _id: null,
        minPrice: { $min: "$price" },
        maxPrice: { $max: "$price" },
        onSale: {
          $max: {
            $cond: [{ $gt: [{ $ifNull: ["$compareAtPrice", 0] }, "$price"] }, 1, 0],
          },
        },
      },
    },
  ]);

  await Product.updateOne(
    { _id: productId },
    {
      minPrice: summary ? summary.minPrice : null,
      maxPrice: summary ? summary.maxPrice : null,
      onSale: Boolean(summary && summary.onSale),
    }
  );
};

const createProduct = async (data) => {
  await assertUnique(data);
  await validateReferences(data);
  return Product.create(data);
};

const VARIANT_POPULATE = [
  { path: "materialId", select: "name slug" },
  { path: "colorId", select: "name slug hexCode" },
  { path: "lugWidthId", select: "value unit label" },
];

/**
 * Product page data: the product plus its variants, cheapest first.
 * Public callers only see an active product and its active variants;
 * admins (includeInactive) see everything.
 */
const getProductDetail = async (query, { includeInactive = false } = {}) => {
  const productQuery = { ...query };
  if (!includeInactive) productQuery.isActive = true;

  const product = await Product.findOne(productQuery).populate(POPULATE).lean();
  if (!product) throw new AppError("Product not found", 404);

  const variantQuery = { productId: product._id };
  if (!includeInactive) variantQuery.isActive = true;

  product.variants = await ProductVariant.find(variantQuery)
    .populate(VARIANT_POPULATE)
    .sort({ price: 1, createdAt: 1 })
    .lean();

  return product;
};

const getProductById = (id, options) => getProductDetail({ _id: id }, options);

const getProductBySlug = (slug, options) => getProductDetail({ slug }, options);

/** The strap screens (/api/products) never edit a watch (M11): Watch Reborn does. */
const assertStrap = (product) => {
  if (product.kind === "watch") throw new AppError("This product is a watch: edit it in Watch Reborn", 400);
};

const updateProduct = async (id, data) => {
  const product = await findOrThrow(id);
  assertStrap(product);
  await assertUnique(data, id);
  await validateReferences(data);

  Object.assign(product, data);
  return product.save();
};

const setProductStatus = async (id, isActive) => {
  const product = await findOrThrow(id);
  assertStrap(product);
  product.isActive = isActive;
  return product.save();
};

module.exports = {
  refreshDerivedPricing,
  createProduct,
  getProductById,
  getProductBySlug,
  updateProduct,
  setProductStatus,
};
