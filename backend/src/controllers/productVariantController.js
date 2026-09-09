const productVariantService = require("../services/productVariantService");

const createProductVariant = async (req, res, next) => {
  try {
    const variant = await productVariantService.createProductVariant(
      req.body
    );

    return res.status(201).json({
      success: true,
      message: "Product variant created successfully.",
      data: variant,
    });
  } catch (error) {
    next(error);
  }
};

const getProductVariants = async (req, res, next) => {
  try {
    const filters = {};

    if (req.query.productId) {
      filters.productId = req.query.productId;
    }

    if (req.query.materialId) {
      filters.materialId = req.query.materialId;
    }

    if (req.query.colorId) {
      filters.colorId = req.query.colorId;
    }

    if (req.query.lugWidthId) {
      filters.lugWidthId = req.query.lugWidthId;
    }

    if (req.query.isActive !== undefined) {
      filters.isActive = req.query.isActive === "true";
    }

    const variants = await productVariantService.getProductVariants(
      filters
    );

    return res.status(200).json({
      success: true,
      message: "Product variants retrieved successfully.",
      data: variants,
    });
  } catch (error) {
    next(error);
  }
};

const getProductVariantById = async (req, res, next) => {
  try {
    const variant = await productVariantService.getProductVariantById(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Product variant retrieved successfully.",
      data: variant,
    });
  } catch (error) {
    next(error);
  }
};

const getProductVariantBySku = async (req, res, next) => {
  try {
    const variant = await productVariantService.getProductVariantBySku(
      req.params.sku
    );

    return res.status(200).json({
      success: true,
      message: "Product variant retrieved successfully.",
      data: variant,
    });
  } catch (error) {
    next(error);
  }
};

const updateProductVariant = async (req, res, next) => {
  try {
    const variant = await productVariantService.updateProductVariant(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Product variant updated successfully.",
      data: variant,
    });
  } catch (error) {
    next(error);
  }
};

const deactivateProductVariant = async (req, res, next) => {
  try {
    const variant =
      await productVariantService.deactivateProductVariant(
        req.params.id
      );

    return res.status(200).json({
      success: true,
      message: "Product variant deactivated successfully.",
      data: variant,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProductVariant,
  getProductVariants,
  getProductVariantById,
  getProductVariantBySku,
  updateProductVariant,
  deactivateProductVariant,
};