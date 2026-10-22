const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const Material = require("../../models/Material");
const Color = require("../../models/Color");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");
const { refreshDerivedPricing } = require("./product.service");
const inventoryService = require("../inventory/inventory.service");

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

const validateWristRange = ({ wristSizeMin, wristSizeMax }) => {
  if (wristSizeMin != null && wristSizeMax != null && wristSizeMax < wristSizeMin) {
    throw new AppError("wristSizeMax cannot be smaller than wristSizeMin", 400);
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

const kindOf = (doc) => (doc?.kind ?? doc?.productKind) === "watch" ? "watch" : "strap";

/**
 * Strap screens edit strap variants, Watch Reborn edits watch variants
 * (M11): a variant is always the same kind as its product.
 */
const assertProductKind = async (productId, kind) => {
  if (!productId) return;
  const product = await Product.findById(productId).select("kind").lean();
  if (product && kindOf(product) !== kind) {
    throw new AppError(kind === "watch" ? "This product is a strap, not a watch" : "This product is a watch: edit it in Watch Reborn", 400);
  }
};

/**
 * Opening stock goes through the inventory ledger ("restock"), so every
 * unit ever sold can be traced back to where it came from.
 */
const createProductVariant = async ({ stock = 0, ...data }, { performedBy = null, kind = "strap" } = {}) => {
  await assertSkuAvailable(data.sku);
  await validateReferences(data);
  await assertProductKind(data.productId, kind);
  validatePricing(data);

  const variant = await ProductVariant.create({ ...data, productKind: kind, stock: 0 });

  if (stock > 0) {
    await inventoryService.adjustStock({
      variantId: variant._id,
      change: stock,
      type: "restock",
      reason: "Opening stock",
      performedBy,
    });
  }

  await refreshDerivedPricing(variant.productId);

  return findOrThrow(variant._id);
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

/**
 * A new stock figure sent with a variant edit is applied as the difference
 * from the current stock, through the inventory ledger. Writing the number
 * directly would leave no record and could undo a sale that happened while
 * the admin had the form open.
 */
const updateProductVariant = async (id, { stock, ...data }, { performedBy = null, kind = "strap" } = {}) => {
  const variant = await findOrThrow(id);
  if (kindOf(variant) !== kind) {
    throw new AppError(kind === "watch" ? "Product variant not found" : "This is a watch: edit it in Watch Reborn", kind === "watch" ? 404 : 400);
  }
  await assertProductKind(data.productId, kind);

  await assertSkuAvailable(data.sku, id);
  await validateReferences(data);
  validatePricing({
    price: data.price ?? variant.price,
    compareAtPrice: data.compareAtPrice !== undefined ? data.compareAtPrice : variant.compareAtPrice,
  });
  validateWristRange({
    wristSizeMin: data.wristSizeMin !== undefined ? data.wristSizeMin : variant.wristSizeMin,
    wristSizeMax: data.wristSizeMax !== undefined ? data.wristSizeMax : variant.wristSizeMax,
  });

  // A watch with no watch photos keeps at least one dial photo.
  if (kind === "watch" && Array.isArray(data.images) && data.images.length === 0) {
    const [product, otherDial] = await Promise.all([
      Product.findById(variant.productId).select("images").lean(),
      ProductVariant.exists({ productId: variant.productId, _id: { $ne: variant._id }, isActive: true, "images.0": { $exists: true } }),
    ]);
    if (!product?.images?.length && !otherDial) {
      throw new AppError("This watch needs a photo: add one under Watch photos or keep one on a dial colour", 400);
    }
  }

  const previousProductId = variant.productId.toString();

  Object.assign(variant, data);
  await variant.save();

  if (stock !== undefined && stock !== variant.stock) {
    await inventoryService.adjustStock({
      variantId: variant._id,
      change: stock - variant.stock,
      reason: "Stock set from the variant edit form",
      performedBy,
    });
  }

  await refreshDerivedPricing(variant.productId);
  if (previousProductId !== variant.productId.toString()) {
    await refreshDerivedPricing(previousProductId);
  }

  return findOrThrow(id);
};

const setProductVariantStatus = async (id, isActive, { kind = "strap" } = {}) => {
  const variant = await findOrThrow(id);
  if (kindOf(variant) !== kind) throw new AppError("Product variant not found", 404);
  variant.isActive = isActive;
  await variant.save();

  await refreshDerivedPricing(variant.productId);

  return variant;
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
