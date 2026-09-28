const mongoose = require("mongoose");

const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const Category = require("../../models/Category");
const Collection = require("../../models/Collection");
const AppError = require("../../errors/AppError");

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

  if (await Product.exists(query)) {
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

const FILTER_FIELDS = {
  categoryId: "categoryIds",
  collectionId: "collectionIds",
};

const FLAG_FIELDS = [
  "isActive",
  "isFeatured",
  "isNewArrival",
  "bestSellerOverride",
  "onSale",
];

const getProducts = async (filters = {}) => {
  const query = {};

  for (const [filter, path] of Object.entries(FILTER_FIELDS)) {
    if (filters[filter]) query[path] = filters[filter];
  }

  for (const flag of FLAG_FIELDS) {
    if (filters[flag] !== undefined) query[flag] = filters[flag];
  }

  return Product.find(query).populate(POPULATE).sort({ createdAt: -1 });
};

const getProductById = async (id) => {
  const product = await Product.findById(id).populate(POPULATE);
  if (!product) throw new AppError("Product not found", 404);
  return product;
};

const getProductBySlug = async (slug) => {
  const product = await Product.findOne({ slug }).populate(POPULATE);
  if (!product) throw new AppError("Product not found", 404);
  return product;
};

const updateProduct = async (id, data) => {
  const product = await findOrThrow(id);
  await assertUnique(data, id);
  await validateReferences(data);

  Object.assign(product, data);
  return product.save();
};

const setProductStatus = async (id, isActive) => {
  const product = await findOrThrow(id);
  product.isActive = isActive;
  return product.save();
};

module.exports = {
  FILTER_FIELDS,
  FLAG_FIELDS,
  refreshDerivedPricing,
  createProduct,
  getProducts,
  getProductById,
  getProductBySlug,
  updateProduct,
  setProductStatus,
};
