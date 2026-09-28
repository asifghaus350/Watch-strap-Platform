const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const Material = require("../../models/Material");
const Color = require("../../models/Color");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");

const POPULATE = [
  { path: "productId", select: "name slug" },
  { path: "materialId", select: "name slug" },
  { path: "colorId", select: "name slug" },
  { path: "lugWidthId", select: "value unit label" },
];

const REFERENCES = [
  { key: "productId", Model: Product, label: "product" },
  { key: "materialId", Model: Material, label: "material" },
  { key: "colorId", Model: Color, label: "color" },
  { key: "lugWidthId", Model: LugWidth, label: "lug width" },
];

/** Checks only the references present in `data`. */
const validateReferences = async (data) => {
  for (const { key, Model, label } of REFERENCES) {
    if (data[key] && !(await Model.exists({ _id: data[key] }))) {
      throw new AppError(`Provided ${label} id is invalid`, 400);
    }
  }
};

const validatePricing = ({ price, compareAtPrice }) => {
  if (compareAtPrice !== undefined && compareAtPrice !== null && compareAtPrice < price) {
    throw new AppError("compareAtPrice cannot be lower than price", 400);
  }
};

const assertSkuAvailable = async (sku, excludeId) => {
  if (!sku) return;

  const query = { sku };
  if (excludeId) query._id = { $ne: excludeId };

  if (await ProductVariant.exists(query)) {
    throw new AppError("Product variant with the same SKU already exists", 409);
  }
};

const findOrThrow = async (id) => {
  const variant = await ProductVariant.findById(id);
  if (!variant) throw new AppError("Product variant not found", 404);
  return variant;
};

const createProductVariant = async (data) => {
  await assertSkuAvailable(data.sku);
  await validateReferences(data);
  validatePricing(data);

  return ProductVariant.create(data);
};

const FILTER_FIELDS = ["productId", "materialId", "colorId", "lugWidthId"];

const getProductVariants = async (filters = {}) => {
  const query = {};

  for (const key of FILTER_FIELDS) {
    if (filters[key]) query[key] = filters[key];
  }

  if (filters.isActive !== undefined) query.isActive = filters.isActive;

  return ProductVariant.find(query).populate(POPULATE).sort({ createdAt: -1 });
};

const getProductVariantById = async (id) => {
  const variant = await ProductVariant.findById(id).populate(POPULATE);
  if (!variant) throw new AppError("Product variant not found", 404);
  return variant;
};

const getProductVariantBySku = async (sku) => {
  const variant = await ProductVariant.findOne({ sku: sku.toUpperCase() }).populate(POPULATE);
  if (!variant) throw new AppError("Product variant not found", 404);
  return variant;
};

const updateProductVariant = async (id, data) => {
  const variant = await findOrThrow(id);

  await assertSkuAvailable(data.sku, id);
  await validateReferences(data);
  validatePricing({
    price: data.price ?? variant.price,
    compareAtPrice: data.compareAtPrice !== undefined ? data.compareAtPrice : variant.compareAtPrice,
  });

  Object.assign(variant, data);
  return variant.save();
};

const setProductVariantStatus = async (id, isActive) => {
  const variant = await findOrThrow(id);
  variant.isActive = isActive;
  return variant.save();
};

module.exports = {
  FILTER_FIELDS,
  createProductVariant,
  getProductVariants,
  getProductVariantById,
  getProductVariantBySku,
  updateProductVariant,
  setProductVariantStatus,
};
