const mongoose = require("mongoose");

const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const Category = require("../../models/Category");
const Collection = require("../../models/Collection");
const Material = require("../../models/Material");
const Color = require("../../models/Color");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");
const { searchWords, wordPattern, startPattern, phrasePattern, vocabularyOf, correctQuery } = require("../../utils/searchTerms");
const { getNewArrivalDays } = require("../settings/settings.service");
const { STRAPS } = require("../../utils/productKind");

/** Units sold before a product counts as a best seller (or set bestSellerOverride). */
const BEST_SELLER_MIN_SOLD = 10;

const SORTS = {
  // Best match first, then what sells (C39).
  relevance: { relevance: -1, soldCount: -1, createdAt: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
  oldest: { createdAt: 1, _id: 1 },
  price_asc: { fromPrice: 1, _id: 1 },
  price_desc: { fromPrice: -1, _id: 1 },
  best_selling: { bestSellerOverride: -1, soldCount: -1, _id: 1 },
  top_rated: { ratingAvg: -1, ratingCount: -1, _id: 1 },
  featured: { isFeatured: -1, createdAt: -1, _id: 1 },
};

/** Products created after this count as new arrivals (newArrivalDays in store settings). */
const newArrivalSince = async () => new Date(Date.now() - (await getNewArrivalDays()) * 24 * 60 * 60 * 1000);

const idBySlug = async (Model, slug, label) => {
  const doc = await Model.findOne({ slug, isActive: true }).select("_id").lean();
  if (!doc) throw new AppError(`${label} not found`, 404);
  return doc._id;
};

/**
 * Products that match the search term through something other than their
 * own text: a variant SKU, or the name of a category, collection, material
 * or colour ("suede" finds suede straps even if the name says "Sand").
 */
const findRelatedProductIds = async (pattern) => {
  const byName = { name: pattern, isActive: true };

  const [categories, collections, materials, colors] = await Promise.all([
    Category.find(byName).distinct("_id"),
    Collection.find(byName).distinct("_id"),
    Material.find(byName).distinct("_id"),
    Color.find(byName).distinct("_id"),
  ]);

  const variantProductIds = await ProductVariant.distinct("productId", {
    isActive: true,
    $or: [{ sku: pattern }, { materialId: { $in: materials } }, { colorId: { $in: colors } }],
  });

  const referencedProductIds = await Product.distinct("_id", {
    ...STRAPS,
    $or: [{ categoryIds: { $in: categories } }, { collectionIds: { $in: collections } }],
  });

  return [...variantProductIds, ...referencedProductIds];
};

/**
 * Product-level conditions: status, categories, collections, flags, search.
 */
const buildProductMatch = async (params) => {
  // The strap shop and the admin product list: never watches (M11).
  const match = { ...STRAPS };

  if (!params.includeInactive) match.isActive = true;

  if (params.category) match.categoryIds = await idBySlug(Category, params.category, "Category");
  if (params.collection) {
    match.collectionIds = await idBySlug(Collection, params.collection, "Collection");
  }

  if (params.featured) match.isFeatured = true;

  if (params.ids) match._id = { $in: params.ids.map((id) => new mongoose.Types.ObjectId(id)) };

  const and = [];

  if (params.newArrival) {
    and.push({ $or: [{ isNewArrival: true }, { createdAt: { $gte: await newArrivalSince() } }] });
  }

  if (params.bestSeller) {
    and.push({ $or: [{ bestSellerOverride: true }, { soldCount: { $gte: BEST_SELLER_MIN_SOLD } }] });
  }

  if (params.minRating !== undefined) match.ratingAvg = { $gte: params.minRating };

  // Search (C39): every word must match the name, the short description or
  // something the product is linked to, in any order ("leather tan" finds
  // "Classic Tan Leather"; "fkm diver" finds the FKM rubber Diver).
  let terms = null;
  const words = params.search ? searchWords(params.search) : [];

  if (words.length) {
    terms = { patterns: words.map(wordPattern), phrase: phrasePattern(params.search), start: startPattern(words[0]) };
    for (const pattern of terms.patterns) {
      const relatedIds = await findRelatedProductIds(pattern);
      and.push({ $or: [{ name: pattern }, { shortDescription: pattern }, { _id: { $in: relatedIds } }] });
    }
  } else if (params.search) {
    // Only punctuation: nothing can match.
    and.push({ _id: null });
  }

  if (and.length) match.$and = and;

  return { match, terms };
};

/**
 * Variant-level conditions. A product matches when at least one of its
 * variants satisfies all of them together (a tan 20mm variant, not a tan
 * 22mm one plus a black 20mm one).
 */
const buildVariantMatch = async (params) => {
  const match = {};

  if (!params.includeInactive) match.isActive = true;

  if (params.material) match.materialId = await idBySlug(Material, params.material, "Material");
  if (params.color) match.colorId = await idBySlug(Color, params.color, "Color");

  if (params.lugWidth) {
    const value = Number.parseFloat(params.lugWidth);
    const lugWidth = await LugWidth.findOne({ value, unit: "mm", isActive: true }).select("_id").lean();
    if (!lugWidth) throw new AppError("Lug width not found", 404);
    match.lugWidthId = lugWidth._id;
  }

  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    match.price = {};
    if (params.minPrice !== undefined) match.price.$gte = params.minPrice;
    if (params.maxPrice !== undefined) match.price.$lte = params.maxPrice;
  }

  if (params.inStock) match.stock = { $gt: 0 };

  const expr = [{ $eq: ["$productId", "$$productId"] }];

  if (params.onSale) {
    expr.push({ $gt: [{ $ifNull: ["$compareAtPrice", 0] }, "$price"] });
  }

  return { ...match, $expr: { $and: expr } };
};

const matchesIn = (field, regex) => ({ $regexMatch: { input: { $ifNull: [field, ""] }, regex } });

/**
 * Relevance (C39): each word scores 4 in the name, 1.5 in the short
 * description and 1 through a link (material, colour, collection, strap
 * type, SKU); the whole query in the name adds 5, and a name that starts
 * with the first word adds 1. Ties go to the better seller.
 */
const relevanceStage = (terms) => ({
  $addFields: {
    relevance: terms
      ? {
          $add: [
            ...terms.patterns.map((regex) => ({
              $switch: {
                branches: [
                  { case: matchesIn("$name", regex), then: 4 },
                  { case: matchesIn("$shortDescription", regex), then: 1.5 },
                ],
                default: 1,
              },
            })),
            { $cond: [matchesIn("$name", terms.phrase), 5, 0] },
            { $cond: [matchesIn("$name", terms.start), 1, 0] },
          ],
        }
      : 0,
  },
});

/**
 * Storefront and admin product listing: search, filters, sorting and
 * server-side pagination in one aggregation.
 *
 * Public results only include active products with at least one active
 * variant matching the variant filters. With includeInactive (admins),
 * products without variants are listed too.
 *
 * @param {object} params validated query (prices in paise)
 */
const searchProducts = async (params) => {
  const result = await runSearch(params);

  // Nothing found for a search: try the closest known words once ("lether"
  // → "leather") and say so (meta.didYouMean).
  if (params.search && result.meta.total === 0 && (params.page ?? 1) === 1) {
    const corrected = correctQuery(params.search, await searchVocabulary());
    if (corrected) {
      const retried = await runSearch({ ...params, search: corrected });
      if (retried.meta.total > 0) return { items: retried.items, meta: { ...retried.meta, didYouMean: corrected } };
    }
  }
  return result;
};

/** Words customers may have meant: product names and the names of what they are linked to. */
const searchVocabulary = async () => {
  const active = { isActive: true };
  const lists = await Promise.all([
    Product.distinct("name", { ...active, ...STRAPS }),
    Category.distinct("name", active),
    Collection.distinct("name", active),
    Material.distinct("name", active),
    Color.distinct("name", active),
  ]);
  return vocabularyOf(lists.flat());
};

const runSearch = async (params) => {
  const { page = 1, limit = 10 } = params;
  const sort = params.sort || (params.search ? "relevance" : "newest");

  const { match, terms } = await buildProductMatch(params);
  const variantMatch = await buildVariantMatch(params);

  const requireVariant = !params.includeInactive || hasVariantFilter(params);
  const newSince = await newArrivalSince();

  const [result] = await Product.aggregate([
    { $match: match },
    {
      $lookup: {
        from: "productvariants",
        let: { productId: "$_id" },
        pipeline: [
          { $match: variantMatch },
          { $project: { price: 1, compareAtPrice: 1, stock: 1, image: { $arrayElemAt: ["$images", 0] } } },
        ],
        as: "variants",
      },
    },
    ...(requireVariant ? [{ $match: { "variants.0": { $exists: true } } }] : []),
    {
      $addFields: {
        fromPrice: { $min: "$variants.price" },
        variantCount: { $size: "$variants" },
        inStock: { $anyElementTrue: { $map: { input: "$variants", in: { $gt: ["$$this.stock", 0] } } } },
        onSale: {
          $anyElementTrue: {
            $map: {
              input: "$variants",
              in: { $gt: [{ $ifNull: ["$$this.compareAtPrice", 0] }, "$$this.price"] },
            },
          },
        },
        isNewArrival: {
          $or: ["$isNewArrival", { $gte: ["$createdAt", newSince] }],
        },
        isBestSeller: {
          $or: ["$bestSellerOverride", { $gte: ["$soldCount", BEST_SELLER_MIN_SOLD] }],
        },
      },
    },
    relevanceStage(terms),
    { $sort: SORTS[sort] },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              name: 1,
              slug: 1,
              shortDescription: 1,
              // The product photo, else the first colour's (photos may live on variants only).
              image: { $ifNull: [{ $arrayElemAt: ["$images", 0] }, { $arrayElemAt: ["$variants.image", 0] }] },
              fromPrice: 1,
              variantCount: 1,
              inStock: 1,
              onSale: 1,
              isNewArrival: 1,
              isBestSeller: 1,
              isFeatured: 1,
              ratingAvg: 1,
              ratingCount: 1,
              // For the offer badge: which promotions cover this strap.
              categoryIds: 1,
              collectionIds: 1,
              ...(params.includeInactive ? { isActive: 1 } : {}),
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

const VARIANT_FILTERS = ["material", "color", "lugWidth", "minPrice", "maxPrice", "inStock", "onSale"];

const hasVariantFilter = (params) =>
  VARIANT_FILTERS.some((key) => params[key] !== undefined && params[key] !== false);

module.exports = {
  SORTS,
  BEST_SELLER_MIN_SOLD,
  searchProducts,
  searchVocabulary,
};
