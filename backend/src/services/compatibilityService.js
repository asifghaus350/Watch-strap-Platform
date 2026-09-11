const CompatibilityMapping = require("../models/CompatibilityMapping");
const ProductVariant = require("../models/ProductVariant");
const WatchBrand = require("../models/WatchBrand");
const WatchSeries = require("../models/WatchSeries");
const WatchModel = require("../models/WatchModel");
const WatchSize = require("../models/WatchSize");
const LugWidth = require("../models/LugWidth");

const createCompatibilityMapping = async (mappingData) => {
  const {
    variantId,
    watchBrandId,
    watchSeriesId,
    watchModelId,
    watchSizeId,
    lugWidthId,
  } = mappingData;

  const variantExists = await ProductVariant.exists({
    _id: variantId,
    isActive: true,
  });

  if (!variantExists) {
    const error = new Error("Product variant not found");
    error.statusCode = 404;
    throw error;
  }

  const brandExists = await WatchBrand.exists({
    _id: watchBrandId,
    isActive: true,
  });

  if (!brandExists) {
    const error = new Error("Watch brand not found");
    error.statusCode = 404;
    throw error;
  }

  const lugWidthExists = await LugWidth.exists({
    _id: lugWidthId,
    isActive: true,
  });

  if (!lugWidthExists) {
    const error = new Error("Lug width not found");
    error.statusCode = 404;
    throw error;
  }

  if (watchSeriesId) {
    const seriesExists = await WatchSeries.exists({
      _id: watchSeriesId,
      brandId: watchBrandId,
      isActive: true,
    });

    if (!seriesExists) {
      const error = new Error(
        "Watch series not found for the selected brand"
      );
      error.statusCode = 404;
      throw error;
    }
  }

  if (watchModelId) {
    const modelExists = await WatchModel.exists({
      _id: watchModelId,
      isActive: true,
    });

    if (!modelExists) {
      const error = new Error("Watch model not found");
      error.statusCode = 404;
      throw error;
    }
  }

  if (watchSizeId) {
    const sizeExists = await WatchSize.exists({
      _id: watchSizeId,
      isActive: true,
    });

    if (!sizeExists) {
      const error = new Error("Watch size not found");
      error.statusCode = 404;
      throw error;
    }
  }

  const existingMapping = await CompatibilityMapping.findOne({
    variantId,
    watchModelId: watchModelId || null,
    watchSizeId: watchSizeId || null,
    lugWidthId,
  });

  if (existingMapping) {
    const error = new Error(
      "This compatibility mapping already exists"
    );
    error.statusCode = 409;
    throw error;
  }

  return CompatibilityMapping.create({
    variantId,
    watchBrandId,
    watchSeriesId: watchSeriesId || null,
    watchModelId: watchModelId || null,
    watchSizeId: watchSizeId || null,
    lugWidthId,
  });
};

const getCompatibilityMappings = async (filters = {}) => {
  const query = {
    isActive: true,
  };

  if (filters.variantId) {
    query.variantId = filters.variantId;
  }

  if (filters.watchBrandId) {
    query.watchBrandId = filters.watchBrandId;
  }

  if (filters.watchSeriesId) {
    query.watchSeriesId = filters.watchSeriesId;
  }

  if (filters.watchModelId) {
    query.watchModelId = filters.watchModelId;
  }

  if (filters.watchSizeId) {
    query.watchSizeId = filters.watchSizeId;
  }

  if (filters.lugWidthId) {
    query.lugWidthId = filters.lugWidthId;
  }

  return CompatibilityMapping.find(query)
    .populate({
      path: "variantId",
      select: "sku price",
    })
    .populate({
      path: "watchBrandId",
      select: "name slug",
    })
    .populate({
      path: "watchSeriesId",
      select: "name slug",
    })
    .populate({
      path: "watchModelId",
      select: "name slug",
    })
    .populate({
      path: "watchSizeId",
      select: "label dimensions",
    })
    .populate({
      path: "lugWidthId",
      select: "value unit label",
    })
    .sort({ createdAt: -1 })
    .lean();
};

const deactivateCompatibilityMapping = async (mappingId) => {
  const mapping = await CompatibilityMapping.findById(mappingId);

  if (!mapping) {
    const error = new Error("Compatibility mapping not found");
    error.statusCode = 404;
    throw error;
  }

  mapping.isActive = false;
  await mapping.save();

  return mapping;
};

module.exports = {
  createCompatibilityMapping,
  getCompatibilityMappings,
  deactivateCompatibilityMapping,
};