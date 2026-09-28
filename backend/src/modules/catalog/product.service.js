const Product = require("../../models/Product");
const Category = require("../../models/Category");
const Collection = require("../../models/Collection");
const Material = require("../../models/Material");
const AppError = require("../../errors/AppError");

const POPULATE = [
  { path: "categoryIds", select: "name slug type" },
  { path: "collectionIds", select: "name slug" },
  { path: "materialId", select: "name slug" },
];

const assertAllExist = async (Model, ids, label) => {
  if (!ids || ids.length === 0) return;

  const uniqueIds = [...new Set(ids.map(String))];
  const count = await Model.countDocuments({ _id: { $in: uniqueIds } });

  if (count !== uniqueIds.length) {
    throw new AppError(`One or more provided ${label} ids are invalid`, 400);
  }
};

const validateReferences = async ({ categoryIds, collectionIds, materialId }) => {
  await assertAllExist(Category, categoryIds, "category");
  await assertAllExist(Collection, collectionIds, "collection");

  if (materialId && !(await Material.exists({ _id: materialId }))) {
    throw new AppError("Provided material id is invalid", 400);
  }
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

const createProduct = async (data) => {
  await assertUnique(data);
  await validateReferences(data);
  return Product.create(data);
};

const FILTER_FIELDS = {
  categoryId: "categoryIds",
  collectionId: "collectionIds",
  materialId: "materialId",
  strapType: "strapType",
};

const FLAG_FIELDS = [
  "isActive",
  "isFeatured",
  "isNewArrival",
  "isBestSeller",
  "isSale",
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
  createProduct,
  getProducts,
  getProductById,
  getProductBySlug,
  updateProduct,
  setProductStatus,
};
