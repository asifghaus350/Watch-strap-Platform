const CompatibilityMapping = require("../../models/CompatibilityMapping");
const ProductVariant = require("../../models/ProductVariant");
const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const WatchSize = require("../../models/WatchSize");
const LugWidth = require("../../models/LugWidth");

const AppError = require("../../errors/AppError");

const createServiceError = (message, statusCode = 400) =>
  new AppError(message, statusCode);

const getActiveDocument = async (Model, id, resourceName) => {
  const document = await Model.findOne({
    _id: id,
    isActive: true,
  }).lean();

  if (!document) {
    throw createServiceError(
      `${resourceName} not found or inactive`,
      404
    );
  }

  return document;
};

const validateWatchHierarchy = async ({
  watchBrandId,
  watchSeriesId,
  watchModelId,
  watchSizeId,
}) => {
  let series = null;
  let model = null;
  let size = null;

  if (watchSeriesId) {
    series = await getActiveDocument(
      WatchSeries,
      watchSeriesId,
      "Watch series"
    );

    if (String(series.brandId) !== String(watchBrandId)) {
      throw createServiceError(
        "Watch series does not belong to the selected watch brand",
        400
      );
    }
  }

  if (watchModelId) {
    model = await getActiveDocument(
      WatchModel,
      watchModelId,
      "Watch model"
    );

    if (!watchSeriesId) {
      throw createServiceError(
        "Watch series is required when watch model is provided",
        400
      );
    }

    if (String(model.seriesId) !== String(watchSeriesId)) {
      throw createServiceError(
        "Watch model does not belong to the selected watch series",
        400
      );
    }
  }

  if (watchSizeId) {
    size = await getActiveDocument(
      WatchSize,
      watchSizeId,
      "Watch size"
    );

    if (!watchModelId) {
      throw createServiceError(
        "Watch model is required when watch size is provided",
        400
      );
    }

    if (String(size.modelId) !== String(watchModelId)) {
      throw createServiceError(
        "Watch size does not belong to the selected watch model",
        400
      );
    }
  }

  return {
    series,
    model,
    size,
  };
};

const validateVariantLugWidth = async (variantId, lugWidthId) => {
  const variant = await getActiveDocument(
    ProductVariant,
    variantId,
    "Product variant"
  );

  if (String(variant.lugWidthId) !== String(lugWidthId)) {
    throw createServiceError(
      "Selected lug width does not match the product variant lug width",
      400
    );
  }

  return variant;
};

const validateLugWidth = async (lugWidthId) => {
  return getActiveDocument(
    LugWidth,
    lugWidthId,
    "Lug width"
  );
};

const validateWatchBrand = async (watchBrandId) => {
  return getActiveDocument(
    WatchBrand,
    watchBrandId,
    "Watch brand"
  );
};

/*
 * Uses the same key as the unique index on CompatibilityMapping:
 * variant + brand + series + model + size.
 */
const checkDuplicateMapping = async ({
  variantId,
  watchBrandId,
  watchSeriesId,
  watchModelId,
  watchSizeId,
  excludeMappingId = null,
}) => {
  const query = {
    variantId,
    watchBrandId,
    watchSeriesId: watchSeriesId || null,
    watchModelId: watchModelId || null,
    watchSizeId: watchSizeId || null,
  };

  if (excludeMappingId) {
    query._id = {
      $ne: excludeMappingId,
    };
  }

  const existingMapping = await CompatibilityMapping.findOne(query)
    .select("_id")
    .lean();

  return existingMapping;
};

const createCompatibilityMapping = async (payload) => {
  const {
    variantId,
    watchBrandId,
    watchSeriesId,
    watchModelId,
    watchSizeId,
    lugWidthId,
    isActive = true,
  } = payload;

  await validateWatchBrand(watchBrandId);

  await validateWatchHierarchy({
    watchBrandId,
    watchSeriesId,
    watchModelId,
    watchSizeId,
  });

  await validateLugWidth(lugWidthId);

  await validateVariantLugWidth(
    variantId,
    lugWidthId
  );

  const duplicate = await checkDuplicateMapping({
    variantId,
    watchBrandId,
    watchSeriesId,
    watchModelId,
    watchSizeId,
  });

  if (duplicate) {
    throw createServiceError(
      "This compatibility mapping already exists",
      409
    );
  }

  try {
    const mapping = await CompatibilityMapping.create({
      variantId,
      watchBrandId,
      watchSeriesId: watchSeriesId || null,
      watchModelId: watchModelId || null,
      watchSizeId: watchSizeId || null,
      lugWidthId,
      isActive,
    });

    return mapping;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "This compatibility mapping already exists",
        409
      );
    }

    throw error;
  }
};

const getCompatibilityMappingById = async (mappingId) => {
  const mapping = await CompatibilityMapping.findById(
    mappingId
  ).lean();

  if (!mapping) {
    throw createServiceError(
      "Compatibility mapping not found",
      404
    );
  }

  return mapping;
};

const updateCompatibilityMapping = async (
  mappingId,
  payload
) => {
  const existingMapping =
    await CompatibilityMapping.findById(mappingId);

  if (!existingMapping) {
    throw createServiceError(
      "Compatibility mapping not found",
      404
    );
  }

  const nextVariantId =
    payload.variantId ?? existingMapping.variantId;

  const nextWatchBrandId =
    payload.watchBrandId ?? existingMapping.watchBrandId;

  const nextWatchSeriesId =
    payload.watchSeriesId !== undefined
      ? payload.watchSeriesId
      : existingMapping.watchSeriesId;

  const nextWatchModelId =
    payload.watchModelId !== undefined
      ? payload.watchModelId
      : existingMapping.watchModelId;

  const nextWatchSizeId =
    payload.watchSizeId !== undefined
      ? payload.watchSizeId
      : existingMapping.watchSizeId;

  const nextLugWidthId =
    payload.lugWidthId ?? existingMapping.lugWidthId;

  if (
    payload.variantId ||
    payload.lugWidthId
  ) {
    await validateVariantLugWidth(
      nextVariantId,
      nextLugWidthId
    );
  }

  await validateWatchBrand(nextWatchBrandId);

  await validateWatchHierarchy({
    watchBrandId: nextWatchBrandId,
    watchSeriesId: nextWatchSeriesId,
    watchModelId: nextWatchModelId,
    watchSizeId: nextWatchSizeId,
  });

  await validateLugWidth(nextLugWidthId);

  const duplicate = await checkDuplicateMapping({
    variantId: nextVariantId,
    watchBrandId: nextWatchBrandId,
    watchSeriesId: nextWatchSeriesId,
    watchModelId: nextWatchModelId,
    watchSizeId: nextWatchSizeId,
    excludeMappingId: mappingId,
  });

  if (duplicate) {
    throw createServiceError(
      "Another compatibility mapping with the same configuration already exists",
      409
    );
  }

  Object.assign(existingMapping, {
    variantId: nextVariantId,
    watchBrandId: nextWatchBrandId,
    watchSeriesId: nextWatchSeriesId || null,
    watchModelId: nextWatchModelId || null,
    watchSizeId: nextWatchSizeId || null,
    lugWidthId: nextLugWidthId,
  });

  if (payload.isActive !== undefined) {
    existingMapping.isActive = payload.isActive;
  }

  try {
    return await existingMapping.save();
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Another compatibility mapping with the same configuration already exists",
        409
      );
    }

    throw error;
  }
};

const deactivateCompatibilityMapping = async (
  mappingId
) => {
  const mapping = await CompatibilityMapping.findById(
    mappingId
  );

  if (!mapping) {
    throw createServiceError(
      "Compatibility mapping not found",
      404
    );
  }

  if (!mapping.isActive) {
    return mapping;
  }

  mapping.isActive = false;

  return mapping.save();
};

const listCompatibilityMappings = async ({
  variantId,
  watchBrandId,
  watchSeriesId,
  watchModelId,
  watchSizeId,
  lugWidthId,
  isActive,
  page = 1,
  limit = 20,
}) => {
  const query = {};

  if (variantId) {
    query.variantId = variantId;
  }

  if (watchBrandId) {
    query.watchBrandId = watchBrandId;
  }

  if (watchSeriesId) {
    query.watchSeriesId = watchSeriesId;
  }

  if (watchModelId) {
    query.watchModelId = watchModelId;
  }

  if (watchSizeId) {
    query.watchSizeId = watchSizeId;
  }

  if (lugWidthId) {
    query.lugWidthId = lugWidthId;
  }

  if (isActive !== undefined) {
    query.isActive = isActive;
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    CompatibilityMapping.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    CompatibilityMapping.countDocuments(query),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

module.exports = {
  createCompatibilityMapping,
  getCompatibilityMappingById,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
  listCompatibilityMappings,
};