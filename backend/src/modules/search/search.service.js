const Category = require("../../models/Category");
const LugWidth = require("../../models/LugWidth");
const Product = require("../../models/Product");
const WatchBrand = require("../../models/WatchBrand");
const WatchModel = require("../../models/WatchModel");
const WatchSeries = require("../../models/WatchSeries");
const { fold, watchLabel } = require("../../utils/watchLabel");
const { searchWords, stem, wordPattern, vocabularyOf, correctQuery } = require("../../utils/searchTerms");
const { searchVocabulary } = require("../catalog/productSearch.service");
const { variantPhotos, photoOf } = require("../catalog/productPhoto");
const { STRAPS } = require("../../utils/productKind");

const LIMITS = { products: 5, watches: 5, categories: 3 };

/**
 * Suggestions while the customer types in the search box: straps by name,
 * watches (brand, series or model, so "presage" leads to the Presage
 * page), strap types and, for "20" or "20mm", that lug width.
 *
 * Each word must appear (in any order) at the start of a word, plurals
 * finding the singular, so "seiko cocktail" finds the Seiko Presage
 * Cocktail Time. When nothing matches, `didYouMean` offers the closest
 * known words ("lether" → "leather", C39).
 *
 * @returns {{ query, products, watches, categories, lugWidths, didYouMean }}
 */
const suggest = async (rawQuery, { corrected = false } = {}) => {
  const query = rawQuery.trim().replace(/\s+/g, " ");
  const words = searchWords(query).slice(0, 5);
  // Only punctuation (".*"): nothing to look for.
  if (!words.length) return { query, products: [], watches: [], categories: [], lugWidths: [], didYouMean: null };
  const patterns = words.map(wordPattern);
  const allWords = (field) => ({ $and: patterns.map((pattern) => ({ [field]: pattern })) });

  const widthMatch = /^(\d{2}(?:\.\d)?)\s*(mm)?$/i.exec(query);

  const [products, categories, lugWidths, brands, series, models] = await Promise.all([
    Product.find({ isActive: true, ...STRAPS, ...allWords("name") })
      .sort({ soldCount: -1, ratingAvg: -1, name: 1 })
      .limit(LIMITS.products)
      .select("name slug images minPrice")
      .lean(),
    Category.find({ isActive: true, type: "strapType", ...allWords("name") })
      .sort({ sortOrder: 1, name: 1 })
      .limit(LIMITS.categories)
      .select("name slug")
      .lean(),
    widthMatch ? LugWidth.find({ isActive: true, value: Number(widthMatch[1]) }).select("label").lean() : [],
    // The watch catalogue is small (brands, series and models number in the
    // hundreds at most), so it is matched here, ignoring accents ("fenix"
    // finds "fēnix") and on full names ("presage" finds its models too).
    WatchBrand.find({ isActive: true }).sort({ name: 1 }).select("name slug type").lean(),
    WatchSeries.find({ isActive: true }).sort({ name: 1 }).select("name slug brandId").lean(),
    WatchModel.find({ isActive: true }).sort({ name: 1 }).select("name slug seriesId").lean(),
  ]);

  const folded = words.map((word) => fold(stem(word)));
  const matches = (label) => {
    const text = fold(label);
    return folded.every((word) => text.includes(word));
  };
  const brandById = new Map(brands.map((brand) => [String(brand._id), brand]));
  const seriesById = new Map(series.map((item) => [String(item._id), item]));

  // General to specific: brands, then series, then models.
  const candidates = [
    ...brands.map((brand) => ({ kind: "brand", label: brand.name, brand: brand.slug, smart: brand.type === "smart" })),
    ...series.flatMap((item) => {
      const brand = brandById.get(String(item.brandId));
      return brand ? [{ kind: "series", label: watchLabel({ brand: brand.name, series: item.name }), brand: brand.slug, series: item.slug }] : [];
    }),
    ...models.flatMap((model) => {
      const parent = seriesById.get(String(model.seriesId));
      const brand = parent && brandById.get(String(parent.brandId));
      return brand
        ? [{ kind: "model", label: watchLabel({ brand: brand.name, series: parent.name, model: model.name }), brand: brand.slug, series: parent.slug, model: model.slug }]
        : [];
    }),
  ];
  const watches = candidates.filter((watch) => matches(watch.label)).slice(0, LIMITS.watches);

  const photos = await variantPhotos(products.filter((product) => !product.images?.length).map((product) => product._id));
  const found = {
    query,
    products: products.map((product) => ({ _id: product._id, name: product.name, slug: product.slug, image: photoOf(product, photos), fromPrice: product.minPrice })),
    watches,
    categories: categories.map(({ _id, name, slug }) => ({ _id, name, slug })),
    lugWidths: lugWidths.map(({ label }) => ({ label })),
    didYouMean: null,
  };

  const nothing = !found.products.length && !found.watches.length && !found.categories.length && !found.lugWidths.length;
  if (!nothing || corrected || !words.length) return found;

  const vocabulary = new Set([...(await searchVocabulary()), ...vocabularyOf(candidates.map((watch) => watch.label))]);
  const better = correctQuery(query, vocabulary);
  if (!better) return found;
  const retried = await suggest(better, { corrected: true });
  const any = retried.products.length || retried.watches.length || retried.categories.length;
  return any ? { ...retried, query, didYouMean: better } : found;
};

module.exports = { LIMITS, suggest };
