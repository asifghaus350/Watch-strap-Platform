const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const WatchSize = require("../../models/WatchSize");
const LugWidth = require("../../models/LugWidth");
const Material = require("../../models/Material");
const Color = require("../../models/Color");
const Category = require("../../models/Category");
const ProductVariant = require("../../models/ProductVariant");
const CompatibilityMapping = require("../../models/CompatibilityMapping");
const AppError = require("../../errors/AppError");
const { STRAP_VARIANTS } = require("../../utils/productKind");

/** Nearby widths offered when nothing matches: ±2 mm. */
const SUGGESTION_RANGE_MM = 2;

const SORTS = {
  newest: { "product.createdAt": -1, _id: 1 },
  price_asc: { fromPrice: 1, _id: 1 },
  price_desc: { fromPrice: -1, _id: 1 },
  // Straps that fit a Watch Reborn watch (M11).
  best_selling: { "product.bestSellerOverride": -1, "product.soldCount": -1, _id: 1 },
};

const findActive = async (Model, query, label) => {
  const doc = await Model.findOne({ ...query, isActive: true }).lean();
  if (!doc) throw new AppError(`${label} not found`, 404);
  return doc;
};

/** Accepts "20", "20mm" or "20 mm". */
const findLugWidth = async (input) => {
  const value = Number.parseFloat(String(input));
  return findActive(LugWidth, { value, unit: "mm" }, "Lug width");
};

/**
 * Resolves the customer's selection (slugs) to documents.
 * Each level is looked up inside its parent, so "series-9" under "apple"
 * cannot resolve to a series of another brand.
 */
const resolveWatch = async ({ brand, series, model, size }) => {
  const resolved = {};

  if (!brand) return resolved;

  resolved.brand = await findActive(WatchBrand, { slug: brand }, "Watch brand");

  if (series) {
    resolved.series = await findActive(
      WatchSeries,
      { brandId: resolved.brand._id, slug: series },
      "Watch series"
    );
  }

  if (model) {
    resolved.model = await findActive(
      WatchModel,
      { seriesId: resolved.series._id, slug: model },
      "Watch model"
    );
  }

  if (size) {
    resolved.size = await findActive(
      WatchSize,
      { modelId: resolved.model._id, label: size },
      "Watch size"
    );
  }

  return resolved;
};

/**
 * Lug-width mode: which width to match. Priority:
 * 1. the lugWidth the customer entered,
 * 2. the selected size's lug width,
 * 3. the model's sizes, when they all share one lug width.
 */
const resolveLugWidthForWatch = async (watch, lugWidthInput) => {
  if (lugWidthInput) {
    return findLugWidth(lugWidthInput);
  }

  if (watch.size) {
    if (!watch.size.lugWidthId) {
      throw new AppError(
        "The lug width of this watch size is not known yet. Choose a lug width instead.",
        400
      );
    }
    return findActive(LugWidth, { _id: watch.size.lugWidthId }, "Lug width");
  }

  if (watch.model) {
    const widths = await WatchSize.distinct("lugWidthId", {
      modelId: watch.model._id,
      isActive: true,
      lugWidthId: { $ne: null },
    });

    if (widths.length === 1) {
      return findActive(LugWidth, { _id: widths[0] }, "Lug width");
    }
  }

  throw new AppError("Select a watch size or a lug width to find straps", 400);
};

/**
 * Explicit mode: variants mapped to this watch. A selected level matches
 * mappings for that exact level or wider ones (null = "all"), so a mapping
 * for "Apple Watch Series 9, any size" matches a 45mm Series 9.
 * Levels the customer has not selected are not restricted.
 */
const findMappedVariantIds = async (watch) => {
  const query = { watchBrandId: watch.brand._id, isActive: true };

  if (watch.series) query.watchSeriesId = { $in: [watch.series._id, null] };
  if (watch.model) query.watchModelId = { $in: [watch.model._id, null] };
  if (watch.size) query.watchSizeId = { $in: [watch.size._id, null] };

  return CompatibilityMapping.distinct("variantId", query);
};

const findBySlug = async (Model, slug, label, extra = {}) => {
  const doc = await Model.findOne({ slug, isActive: true, ...extra }).select("_id").lean();
  if (!doc) throw new AppError(`${label} not found`, 404);
  return doc._id;
};

/**
 * Customer preferences narrow the compatible set; they never widen it.
 */
const buildPreferenceFilters = async ({ material, color, strapType, minPrice, maxPrice, inStock }) => {
  const variant = {};
  const product = {};

  if (material) variant.materialId = await findBySlug(Material, material, "Material");
  if (color) variant.colorId = await findBySlug(Color, color, "Color");

  if (minPrice !== undefined || maxPrice !== undefined) {
    variant.price = {};
    if (minPrice !== undefined) variant.price.$gte = minPrice;
    if (maxPrice !== undefined) variant.price.$lte = maxPrice;
  }

  if (inStock) variant.stock = { $gt: 0 };

  if (strapType) {
    product["product.categoryIds"] = await findBySlug(Category, strapType, "Strap type", {
      type: "strapType",
    });
  }

  return { variant, product };
};

/**
 * Groups matching variants into product cards and paginates by product.
 * Only active variants of active products are returned.
 */
const aggregateProducts = async ({ variantMatch, productMatch, sort, page, limit }) => {
  const [result] = await ProductVariant.aggregate([
    { $match: { ...variantMatch, ...STRAP_VARIANTS, isActive: true } },
    {
      $group: {
        _id: "$productId",
        matchingVariantIds: { $push: "$_id" },
        fromPrice: { $min: "$price" },
        inStock: { $max: { $gt: ["$stock", 0] } },
        onSale: { $max: { $gt: [{ $ifNull: ["$compareAtPrice", 0] }, "$price"] } },
        // For straps that keep their photos on their colours only.
        variantPhotos: { $push: { $arrayElemAt: ["$images", 0] } },
      },
    },
    {
      $lookup: {
        from: "products",
        localField: "_id",
        foreignField: "_id",
        as: "product",
      },
    },
    { $unwind: "$product" },
    { $match: { "product.isActive": true, "product.kind": { $ne: "watch" }, ...productMatch } },
    { $sort: SORTS[sort] },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: "$product._id",
              name: "$product.name",
              slug: "$product.slug",
              shortDescription: "$product.shortDescription",
              image: { $ifNull: [{ $arrayElemAt: ["$product.images", 0] }, { $arrayElemAt: ["$variantPhotos", 0] }] },
              isNewArrival: "$product.isNewArrival",
              ratingAvg: "$product.ratingAvg",
              ratingCount: "$product.ratingCount",
              fromPrice: 1,
              onSale: 1,
              inStock: 1,
              matchingVariantIds: 1,
            },
          },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const total = result.total[0] ? result.total[0].count : 0;

  return {
    items: result.items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

/**
 * Lug widths within ±2 mm of the requested one that have at least one
 * in-stock active variant of an active product.
 */
const suggestNearbyLugWidths = async (lugWidth) => {
  const nearby = await LugWidth.find({
    isActive: true,
    unit: lugWidth.unit,
    value: {
      $gte: lugWidth.value - SUGGESTION_RANGE_MM,
      $lte: lugWidth.value + SUGGESTION_RANGE_MM,
      $ne: lugWidth.value,
    },
  })
    .sort({ value: 1 })
    .lean();

  if (nearby.length === 0) return [];

  const counts = await ProductVariant.aggregate([
    {
      $match: {
        lugWidthId: { $in: nearby.map((width) => width._id) },
        fitting: "standard",
        isActive: true,
        stock: { $gt: 0 },
      },
    },
    { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
    { $match: { "product.isActive": true, "product.kind": { $ne: "watch" } } },
    { $group: { _id: "$lugWidthId", products: { $addToSet: "$productId" } } },
  ]);

  const countById = new Map(counts.map((row) => [String(row._id), row.products.length]));

  return nearby
    .filter((width) => countById.has(String(width._id)))
    .map((width) => ({
      value: width.value,
      unit: width.unit,
      label: width.label,
      productCount: countById.get(String(width._id)),
    }));
};

const summarize = (doc, fields) => {
  if (!doc) return null;
  const summary = { _id: doc._id };
  for (const field of fields) summary[field] = doc[field];
  return summary;
};

/**
 * Find My Strap.
 *
 * @param {object} params validated query: brand, series, model, size, lugWidth,
 *   material, color, strapType, minPrice, maxPrice (paise), inStock, sort, page, limit
 */
const findStraps = async (params) => {
  const { brand, lugWidth: lugWidthInput, sort = "newest", page = 1, limit = 10 } = params;

  if (!brand && !lugWidthInput) {
    throw new AppError("Select a watch brand or a lug width to find straps", 400);
  }

  const watch = await resolveWatch(params);
  const mode = watch.brand ? watch.brand.compatibilityMode : "lugWidth";

  const variantMatch = {};
  let lugWidth = null;

  if (mode === "lugWidth") {
    lugWidth = await resolveLugWidthForWatch(watch, lugWidthInput);
    variantMatch.lugWidthId = lugWidth._id;
    // Proprietary straps (Apple Watch connectors...) never fit by lug width.
    variantMatch.fitting = "standard";
  } else {
    const variantIds = await findMappedVariantIds(watch);
    variantMatch._id = { $in: variantIds };

    // An entered lug width narrows explicit matches too.
    if (lugWidthInput) {
      lugWidth = await findLugWidth(lugWidthInput);
      variantMatch.lugWidthId = lugWidth._id;
    }
  }

  const preferences = await buildPreferenceFilters(params);

  const { items, meta } = await aggregateProducts({
    variantMatch: { ...variantMatch, ...preferences.variant },
    productMatch: preferences.product,
    sort,
    page,
    limit,
  });

  const suggestions =
    meta.total === 0 && mode === "lugWidth" ? await suggestNearbyLugWidths(lugWidth) : [];

  return {
    resolved: {
      brand: summarize(watch.brand, ["name", "slug", "compatibilityMode"]),
      series: summarize(watch.series, ["name", "slug"]),
      model: summarize(watch.model, ["name", "slug", "image"]),
      size: summarize(watch.size, ["label", "dimensions"]),
      lugWidth: summarize(lugWidth, ["value", "unit", "label"]),
    },
    mode,
    items,
    meta,
    suggestions,
  };
};

/**
 * Straps that fit a Watch Reborn watch (M11 Part 3). A watch linked to a
 * finder model of a brand matched by mappings (smartwatches) gets the mapped
 * straps; any other watch gets standard straps of its lug width. In-stock
 * variants only, best sellers first. Returns null when the watch has
 * neither (nothing to match on).
 *
 * `link` is where "See every strap that fits" goes: Find My Strap for a
 * finder model, else the shop filtered by lug width.
 */
const strapsForWatch = async ({ watchModelId, lugWidthId }, limit = 8) => {
  const model = watchModelId ? await WatchModel.findOne({ _id: watchModelId, isActive: true }).lean() : null;
  const series = model ? await WatchSeries.findOne({ _id: model.seriesId, isActive: true }).lean() : null;
  const brand = series ? await WatchBrand.findOne({ _id: series.brandId, isActive: true }).lean() : null;

  const variantMatch = { stock: { $gt: 0 } };
  let lugWidth = null;

  if (brand && brand.compatibilityMode === "explicit") {
    variantMatch._id = { $in: await findMappedVariantIds({ brand, series, model }) };
  } else {
    lugWidth = lugWidthId ? await LugWidth.findOne({ _id: lugWidthId, isActive: true }).lean() : null;
    if (!lugWidth) return null;
    variantMatch.lugWidthId = lugWidth._id;
    variantMatch.fitting = "standard";
  }

  const { items, meta } = await aggregateProducts({ variantMatch, productMatch: {}, sort: "best_selling", page: 1, limit });

  const params = brand ? new URLSearchParams({ brand: brand.slug, series: series.slug, model: model.slug }) : null;
  if (params && lugWidth) params.set("lugWidth", lugWidth.label);

  return {
    items,
    total: meta.total,
    lugWidth: summarize(lugWidth, ["value", "unit", "label"]),
    link: params ? `/find-my-strap?${params}` : `/shop?lugWidth=${encodeURIComponent(lugWidth.label)}`,
  };
};

/**
 * Product page "Fits" list for one variant: the explicit watches it is
 * mapped to, plus the lug width it fits on any traditional watch.
 */
const getVariantCompatibility = async (variantId) => {
  const variant = await ProductVariant.findOne({ _id: variantId, isActive: true })
    .populate({ path: "lugWidthId", select: "value unit label" })
    .lean();

  if (!variant) throw new AppError("Product variant not found", 404);

  const mappings = await CompatibilityMapping.find({ variantId, isActive: true })
    .populate({ path: "watchBrandId", select: "name slug isActive" })
    .populate({ path: "watchSeriesId", select: "name slug isActive" })
    .populate({ path: "watchModelId", select: "name slug isActive" })
    .populate({ path: "watchSizeId", select: "label isActive" })
    .lean();

  const levels = ["watchBrandId", "watchSeriesId", "watchModelId", "watchSizeId"];

  // Hide mappings whose watch (or any parent level) has been deactivated.
  const watches = mappings
    .filter((mapping) => levels.every((level) => !mapping[level] || mapping[level].isActive))
    .map((mapping) => {
      const [brand, series, model, size] = levels.map((level) => mapping[level]);
      const scope = size ? "size" : model ? "model" : series ? "series" : "brand";

      return {
        scope,
        brand: summarize(brand, ["name", "slug"]),
        series: summarize(series, ["name", "slug"]),
        model: summarize(model, ["name", "slug"]),
        size: summarize(size, ["label"]),
      };
    });

  return {
    variantId: variant._id,
    fitting: variant.fitting,
    // A standard strap also fits any traditional watch with this lug width.
    lugWidth:
      variant.fitting === "standard"
        ? summarize(variant.lugWidthId, ["value", "unit", "label"])
        : null,
    watches,
  };
};

/**
 * Does one variant fit one watch? The same rules as Find My Strap:
 * smartwatch brands by explicit mapping, other watches by lug width.
 *
 * @param {{ lugWidthId, fitting }} variant
 * @param {{ brand?, series?, model?, size? }} watch resolved documents
 * @param {string} [lugWidthInput] a lug width the customer gave, e.g. "20mm"
 * @returns {Promise<boolean | null>} null when the lug width is not known
 */
const variantFitsWatch = async (variant, watch, lugWidthInput) => {
  const mode = watch.brand ? watch.brand.compatibilityMode : "lugWidth";

  if (mode === "lugWidth") {
    let width;
    try {
      width = await resolveLugWidthForWatch(watch, lugWidthInput);
    } catch {
      return null;
    }
    return variant.fitting === "standard" && String(variant.lugWidthId) === String(width._id);
  }

  const query = { watchBrandId: watch.brand._id, isActive: true, variantId: variant._id };
  if (watch.series) query.watchSeriesId = { $in: [watch.series._id, null] };
  if (watch.model) query.watchModelId = { $in: [watch.model._id, null] };
  if (watch.size) query.watchSizeId = { $in: [watch.size._id, null] };
  return Boolean(await CompatibilityMapping.exists(query));
};

module.exports = {
  SORTS,
  findStraps,
  strapsForWatch,
  getVariantCompatibility,
  resolveWatch,
  findLugWidth,
  variantFitsWatch,
};
