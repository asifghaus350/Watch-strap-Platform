const CompatibilityMapping = require("../../models/CompatibilityMapping");
const ProductVariant = require("../../models/ProductVariant");
const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const WatchSize = require("../../models/WatchSize");
const AppError = require("../../errors/AppError");

const getActiveDocument = async (Model, id, resourceName) => {
  const document = await Model.findOne({ _id: id, isActive: true }).lean();

  if (!document) {
    throw new AppError(`${resourceName} not found or inactive`, 404);
  }

  return document;
};

/**
 * Mappings exist only for brands matched explicitly (Apple Watch, Garmin...).
 * Traditional brands match by lug width, so a mapping would be ignored.
 */
const validateWatchBrand = async (watchBrandId) => {
  const brand = await getActiveDocument(WatchBrand, watchBrandId, "Watch brand");

  if (brand.compatibilityMode !== "explicit") {
    throw new AppError(
      `${brand.name} is matched by lug width, so it does not use compatibility mappings`,
      400
    );
  }

  return brand;
};

/**
 * Each level given must belong to the level above it, and a level can only
 * be set when its parent is set (size needs model, model needs series).
 */
const validateWatchHierarchy = async ({
  watchBrandId,
  watchSeriesId,
  watchModelId,
  watchSizeId,
}) => {
  if (watchSeriesId) {
    const series = await getActiveDocument(WatchSeries, watchSeriesId, "Watch series");

    if (String(series.brandId) !== String(watchBrandId)) {
      throw new AppError("Watch series does not belong to the selected watch brand", 400);
    }
  }

  if (watchModelId) {
    if (!watchSeriesId) {
      throw new AppError("Watch series is required when watch model is provided", 400);
    }

    const model = await getActiveDocument(WatchModel, watchModelId, "Watch model");

    if (String(model.seriesId) !== String(watchSeriesId)) {
      throw new AppError("Watch model does not belong to the selected watch series", 400);
    }
  }

  if (watchSizeId) {
    if (!watchModelId) {
      throw new AppError("Watch model is required when watch size is provided", 400);
    }

    const size = await getActiveDocument(WatchSize, watchSizeId, "Watch size");

    if (String(size.modelId) !== String(watchModelId)) {
      throw new AppError("Watch size does not belong to the selected watch model", 400);
    }
  }
};

/** Normalizes the key fields exactly as the unique index stores them. */
const toMappingKey = ({ variantId, watchBrandId, watchSeriesId, watchModelId, watchSizeId }) => ({
  variantId,
  watchBrandId,
  watchSeriesId: watchSeriesId || null,
  watchModelId: watchModelId || null,
  watchSizeId: watchSizeId || null,
});

const assertNotDuplicate = async (key, excludeMappingId = null) => {
  const query = { ...key };

  if (excludeMappingId) {
    query._id = { $ne: excludeMappingId };
  }

  if (await CompatibilityMapping.exists(query)) {
    throw new AppError("This compatibility mapping already exists", 409);
  }
};

const validateMapping = async (key) => {
  const variant = await getActiveDocument(ProductVariant, key.variantId, "Product variant");
  // Watches are never mapped: their straps come from their lug width (M11).
  if (variant?.productKind === "watch") throw new AppError("Only straps can be mapped to watches", 400);
  await validateWatchBrand(key.watchBrandId);
  await validateWatchHierarchy(key);
};

const createCompatibilityMapping = async ({ isActive = true, ...payload }) => {
  const key = toMappingKey(payload);

  await validateMapping(key);
  await assertNotDuplicate(key);

  // The unique index still guards against a concurrent duplicate (→ 409).
  return CompatibilityMapping.create({ ...key, isActive });
};

const getCompatibilityMappingById = async (mappingId) => {
  const mapping = await CompatibilityMapping.findById(mappingId).lean();

  if (!mapping) {
    throw new AppError("Compatibility mapping not found", 404);
  }

  return mapping;
};

/**
 * Partial update. A field sent as null clears that level of the hierarchy
 * (e.g. watchSizeId: null widens the mapping to every size of the model).
 */
const updateCompatibilityMapping = async (mappingId, payload) => {
  const mapping = await CompatibilityMapping.findById(mappingId);

  if (!mapping) {
    throw new AppError("Compatibility mapping not found", 404);
  }

  const pick = (field) => (payload[field] !== undefined ? payload[field] : mapping[field]);

  const key = toMappingKey({
    variantId: pick("variantId"),
    watchBrandId: pick("watchBrandId"),
    watchSeriesId: pick("watchSeriesId"),
    watchModelId: pick("watchModelId"),
    watchSizeId: pick("watchSizeId"),
  });

  await validateMapping(key);
  await assertNotDuplicate(key, mappingId);

  Object.assign(mapping, key);

  if (payload.isActive !== undefined) {
    mapping.isActive = payload.isActive;
  }

  return mapping.save();
};

const deactivateCompatibilityMapping = async (mappingId) => {
  const mapping = await CompatibilityMapping.findById(mappingId);

  if (!mapping) {
    throw new AppError("Compatibility mapping not found", 404);
  }

  if (mapping.isActive) {
    mapping.isActive = false;
    await mapping.save();
  }

  return mapping;
};

/**
 * Creates many mappings at once, e.g. one Apple strap for ten models.
 *
 * Every entry is validated first; if any entry is invalid nothing is
 * written and the error names the entry's index. Mappings that already
 * exist (or repeat inside the request) are skipped, not treated as errors.
 */
const createMappingsBulk = async (entries) => {
  const keys = entries.map(toMappingKey);

  for (const [index, key] of keys.entries()) {
    try {
      await validateMapping(key);
    } catch (error) {
      throw new AppError(`Mapping ${index + 1}: ${error.message}`, error.statusCode || 400);
    }
  }

  const created = [];
  let skipped = 0;
  const seen = new Set();

  for (const key of keys) {
    const fingerprint = JSON.stringify(key);

    if (seen.has(fingerprint) || (await CompatibilityMapping.exists(key))) {
      skipped += 1;
      continue;
    }

    seen.add(fingerprint);

    try {
      created.push(await CompatibilityMapping.create(key));
    } catch (error) {
      // A concurrent request created the same mapping.
      if (error.code !== 11000) throw error;
      skipped += 1;
    }
  }

  return { created, createdCount: created.length, skippedCount: skipped };
};

const LIST_FILTERS = ["variantId", "watchBrandId", "watchSeriesId", "watchModelId", "watchSizeId"];

// Names for the admin list: which strap, and which watches it fits.
const LIST_POPULATE = [
  {
    path: "variantId",
    select: "sku optionLabel fitting isActive productId colorId",
    populate: [
      { path: "productId", select: "name slug" },
      { path: "colorId", select: "name" },
    ],
  },
  { path: "watchBrandId", select: "name slug" },
  { path: "watchSeriesId", select: "name slug" },
  { path: "watchModelId", select: "name slug" },
  { path: "watchSizeId", select: "label" },
];

const listCompatibilityMappings = async ({ isActive, page = 1, limit = 10, ...filters }) => {
  const query = {};

  for (const key of LIST_FILTERS) {
    if (filters[key]) query[key] = filters[key];
  }

  if (isActive !== undefined) {
    query.isActive = isActive;
  }

  const [items, total] = await Promise.all([
    CompatibilityMapping.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(LIST_POPULATE)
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
  LIST_FILTERS,
  createCompatibilityMapping,
  createMappingsBulk,
  getCompatibilityMappingById,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
  listCompatibilityMappings,
};
