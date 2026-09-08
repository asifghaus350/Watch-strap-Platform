const ProductVariant = require("../models/ProductVariant");
const Product = require("../models/Product");
const Material = require("../models/Material");
const Color = require("../models/Color");

const validateReferences = async (variantData) => {
  const { productId, materialId, colorId } = variantData;

  const productExists = await Product.exists({
    _id: productId,
  });

  if (!productExists) {
    const error = new Error("Provided product ID is invalid.");
    error.statusCode = 400;
    throw error;
  }

  if (materialId) {
    const materialExists = await Material.exists({
      _id: materialId,
    });

    if (!materialExists) {
      const error = new Error("Provided material ID is invalid.");
      error.statusCode = 400;
      throw error;
    }
  }

  if (colorId) {
    const colorExists = await Color.exists({
      _id: colorId,
    });

    if (!colorExists) {
      const error = new Error("Provided color ID is invalid.");
      error.statusCode = 400;
      throw error;
    }
  }
};

const validatePricing = (variantData) => {
  const { price, compareAtPrice } = variantData;

  if (
    compareAtPrice !== undefined &&
    compareAtPrice !== null &&
    compareAtPrice < price
  ) {
    const error = new Error(
      "compareAtPrice cannot be lower than price."
    );
    error.statusCode = 400;
    throw error;
  }
};

const createProductVariant = async (variantData) => {
  const { sku } = variantData;

  const existingVariant = await ProductVariant.findOne({
    sku: sku.toUpperCase(),
  });

  if (existingVariant) {
    const error = new Error(
      "Product variant with the same SKU already exists."
    );
    error.statusCode = 409;
    throw error;
  }

  await validateReferences(variantData);
  validatePricing(variantData);

  return await ProductVariant.create({
    ...variantData,
    sku: sku.toUpperCase(),
  });
};

const getProductVariants = async (filters = {}) => {
  const query = {};

  if (filters.productId) {
    query.productId = filters.productId;
  }

  if (filters.materialId) {
    query.materialId = filters.materialId;
  }

  if (filters.colorId) {
    query.colorId = filters.colorId;
  }

  if (filters.lugWidthId) {
    query.lugWidthId = filters.lugWidthId;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  return await ProductVariant.find(query)
    .populate("productId", "name slug")
    .populate("materialId", "name slug")
    .populate("colorId", "name slug")
    .sort({
      createdAt: -1,
    });
};

const getProductVariantById = async (variantId) => {
  const variant = await ProductVariant.findById(variantId)
    .populate("productId", "name slug")
    .populate("materialId", "name slug")
    .populate("colorId", "name slug");

  if (!variant) {
    const error = new Error("Product variant not found.");
    error.statusCode = 404;
    throw error;
  }

  return variant;
};

const getProductVariantBySku = async (sku) => {
  const variant = await ProductVariant.findOne({
    sku: sku.toUpperCase(),
  })
    .populate("productId", "name slug")
    .populate("materialId", "name slug")
    .populate("colorId", "name slug");

  if (!variant) {
    const error = new Error("Product variant not found.");
    error.statusCode = 404;
    throw error;
  }

  return variant;
};

const updateProductVariant = async (variantId, updateData) => {
  const variant = await ProductVariant.findById(variantId);

  if (!variant) {
    const error = new Error("Product variant not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.sku) {
    updateData.sku = updateData.sku.toUpperCase();

    const duplicateVariant = await ProductVariant.findOne({
      sku: updateData.sku,
      _id: { $ne: variantId },
    });

    if (duplicateVariant) {
      const error = new Error(
        "Another product variant with the same SKU already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  const mergedData = {
    ...variant.toObject(),
    ...updateData,
  };

  await validateReferences(mergedData);
  validatePricing(mergedData);

  Object.assign(variant, updateData);

  return await variant.save();
};

const deactivateProductVariant = async (variantId) => {
  const variant = await ProductVariant.findById(variantId);

  if (!variant) {
    const error = new Error("Product variant not found.");
    error.statusCode = 404;
    throw error;
  }

  variant.isActive = false;

  return await variant.save();
};

module.exports = {
  createProductVariant,
  getProductVariants,
  getProductVariantById,
  getProductVariantBySku,
  updateProductVariant,
  deactivateProductVariant,
};