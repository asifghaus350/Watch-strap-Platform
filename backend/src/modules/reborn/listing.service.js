const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const WatchMaker = require("../../models/WatchMaker");
const InventoryTransaction = require("../../models/InventoryTransaction");
const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const W = require("../../constants/watches");
const { WATCHES } = require("../../utils/productKind");
const { searchWords, wordPattern } = require("../../utils/searchTerms");
const { COUNTED_ORDERS } = require("../admin/salesFilter");
const { getNewArrivalDays, getSettings } = require("../settings/settings.service");
const { BEST_SELLER_MIN_SOLD } = require("../catalog/productSearch.service");
const { liveTiles } = require("./promoTile.service");
const { strapsForWatch } = require("../compatibility/finder.service");
const { searchProducts } = require("../catalog/productSearch.service");
const { liveHolds } = require("../orders/hold.service");

/**
 * Watch Reborn storefront (M11 Part 2): listings with filters and counts,
 * the Watch Reborn home and brand pages.
 *
 * The listing works on the whole live watch catalogue in memory: each
 * filter's counts are "what you would get if you also ticked this", which
 * needs every other filter applied except its own. Fine for a few thousand
 * watches; past that, move the counting into MongoDB ($facet).
 */

const DAY = 24 * 60 * 60 * 1000;
// A sold vintage piece stays listed as "Sold" this long, then leaves the listings.
const SOLD_SHOWN_DAYS = 30;
// "Trending": units sold in the last week from real orders.
const TRENDING_DAYS = 7;
const TRENDING_MIN_UNITS = 5;
// "Only N left" on new watches.
const FEW_LEFT = 2;

const slugOf = (text) =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const option = (value, label, extra = {}) => ({ value, label, ...extra });

const PRICE_RANGES = [
  ["under-2000", "Under ₹2,000", 0, 200000],
  ["2000-5000", "₹2,000 to ₹5,000", 200000, 500000],
  ["5000-10000", "₹5,000 to ₹10,000", 500000, 1000000],
  ["10000-20000", "₹10,000 to ₹20,000", 1000000, 2000000],
  ["20000-50000", "₹20,000 to ₹50,000", 2000000, 5000000],
  ["above-50000", "Above ₹50,000", 5000000, Infinity],
].map(([value, label, min, max]) => ({ value, label, min, max }));

const DIAL_SIZES = [
  ["under-32", "Under 32 mm", 0, 32],
  ["32-38", "32 to 38 mm", 32, 38],
  ["38-42", "38 to 42 mm", 38, 42.01],
  ["over-42", "Over 42 mm", 42.01, Infinity],
].map(([value, label, min, max]) => ({ value, label, min, max }));

const DISCOUNTS = [10, 20, 30, 40].map((percent) => ({ value: String(percent), label: `${percent}% off or more`, min: percent }));

const inRange = (ranges, number) => (typeof number === "number" ? ranges.filter((range) => number >= range.min && number < range.max).map((range) => range.value) : []);

const discountOf = (variant) =>
  variant.compareAtPrice > variant.price ? Math.floor(((variant.compareAtPrice - variant.price) / variant.compareAtPrice) * 100) : 0;

const decadeOf = (vintage) => {
  if (!vintage) return null;
  if (vintage.year) return `${Math.floor(vintage.year / 10) * 10}s`;
  return vintage.decade || null;
};

/**
 * Every filter. `level: "variant"` filters look at a dial colour (variant):
 * a watch matches when one of its variants passes all of them together.
 * `options` fixes the list and its order; without it, options come from
 * the watches themselves (brands, collections, strap colours, decades).
 * `single` filters take one value (discount is a threshold).
 */
const FILTERS = [
  { key: "condition", label: "Type", of: (entry) => [entry.condition], options: () => W.WATCH_CONDITIONS },
  {
    key: "brand",
    label: "Brand",
    of: (entry) => [entry.maker.slug],
    options: (context) => context.makers.map((maker) => option(maker.slug, maker.name)),
  },
  { key: "price", label: "Price", level: "variant", of: (variant) => inRange(PRICE_RANGES, variant.price), options: () => PRICE_RANGES.map(({ value, label }) => option(value, label)) },
  { key: "gender", label: "Gender", of: (entry) => [entry.watch.gender], options: () => W.WATCH_GENDERS },
  { key: "occasion", label: "Occasion", of: (entry) => entry.watch.occasions || [], options: () => W.WATCH_OCCASIONS },
  { key: "strapMaterial", label: "Strap material", of: (entry) => [entry.watch.strapMaterial], options: () => W.WATCH_STRAP_MATERIALS },
  { key: "strapColour", label: "Strap colour", of: (entry) => (entry.watch.strapColour ? [slugOf(entry.watch.strapColour)] : []), labelOf: (entry) => entry.watch.strapColour },
  {
    key: "discount",
    label: "Discount",
    level: "variant",
    single: true,
    of: (variant) => DISCOUNTS.filter((range) => discountOf(variant) >= range.min).map((range) => range.value),
    options: () => DISCOUNTS.map(({ value, label }) => option(value, label)),
  },
  { key: "function", label: "Function", of: (entry) => entry.watch.functions || [], options: () => W.WATCH_FUNCTIONS },
  { key: "collection", label: "Collection", of: (entry) => (entry.watch.collectionName ? [slugOf(entry.watch.collectionName)] : []), labelOf: (entry) => entry.watch.collectionName },
  {
    key: "dialColour",
    label: "Dial colour",
    level: "variant",
    of: (variant) => (variant.dialColour ? [variant.dialColour] : []),
    options: () => W.DIAL_COLOURS.map(({ value, label, hex }) => option(value, label, { hex })),
  },
  { key: "dialShape", label: "Dial shape", of: (entry) => (entry.watch.dialShape ? [entry.watch.dialShape] : []), options: () => W.WATCH_DIAL_SHAPES },
  { key: "dialSize", label: "Dial size", of: (entry) => inRange(DIAL_SIZES, entry.watch.caseSizeMm), options: () => DIAL_SIZES.map(({ value, label }) => option(value, label)) },
  { key: "movement", label: "Movement", of: (entry) => [entry.watch.movement], options: () => W.WATCH_MOVEMENTS },
  { key: "displayType", label: "Display", of: (entry) => (entry.watch.displayType ? [entry.watch.displayType] : []), options: () => W.WATCH_DISPLAY_TYPES },
  // Vintage only.
  { key: "decade", label: "Decade", of: (entry) => [decadeOf(entry.watch.vintage)].filter(Boolean), labelOf: (entry) => decadeOf(entry.watch.vintage), sort: "value" },
  {
    key: "grade",
    label: "Condition",
    of: (entry) => (entry.watch.vintage?.grade ? [entry.watch.vintage.grade] : []),
    options: () => W.VINTAGE_GRADES.map(({ value, label }) => option(value, label)),
  },
  { key: "boxAndPapers", label: "Box and papers", of: (entry) => (entry.watch.vintage?.boxAndPapers ? [entry.watch.vintage.boxAndPapers] : []), options: () => W.BOX_AND_PAPERS },
];

const FILTER_KEYS = FILTERS.map((filter) => filter.key);
const PRODUCT_FILTERS = FILTERS.filter((filter) => filter.level !== "variant");
const VARIANT_FILTERS = FILTERS.filter((filter) => filter.level === "variant");

const SORTS = ["featured", "newest", "price_asc", "price_desc", "best_selling", "top_rated", "discount"];

/** Which of the given sold vintage variants sold, and when (the ledger's last move to 0). */
const soldDates = async (variantIds) => {
  if (!variantIds.length) return new Map();
  const rows = await InventoryTransaction.aggregate([
    // Only a sale: a piece taken off sale by hand (repair) is not "Sold".
    { $match: { variantId: { $in: variantIds }, newStock: 0, type: "sale" } },
    { $group: { _id: "$variantId", at: { $max: "$createdAt" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.at]));
};

/** Units of each watch sold in real orders over the last week (gifts not counted). */
const recentUnits = async (productIds) => {
  if (!productIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { ...COUNTED_ORDERS, createdAt: { $gte: new Date(Date.now() - TRENDING_DAYS * DAY) } } },
    { $unwind: "$items" },
    { $match: { "items.productId": { $in: productIds }, "items.isGift": { $ne: true } } },
    { $group: { _id: "$items.productId", units: { $sum: "$items.quantity" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.units]));
};

/**
 * The live watch catalogue: active watches of active makers with at least
 * one active variant. A vintage piece that sold more than 30 days ago (or
 * was never in stock) is left out; one sold since is kept as "Sold".
 */
const loadCatalogue = async () => {
  const makers = await WatchMaker.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  const makerById = new Map(makers.map((maker) => [String(maker._id), maker]));

  const products = await Product.find({ ...WATCHES, isActive: true, "watch.makerId": { $in: makers.map((maker) => maker._id) } })
    .select("name slug images shortDescription condition isFeatured isNewArrival bestSellerOverride soldCount ratingAvg ratingCount createdAt watch")
    .lean();

  const variants = await ProductVariant.find({ productId: { $in: products.map((product) => product._id) }, isActive: true })
    .select("productId sku dialColour price compareAtPrice stock images")
    .sort({ createdAt: 1 })
    .lean();
  const variantsOf = new Map();
  for (const variant of variants) {
    const key = String(variant.productId);
    if (!variantsOf.has(key)) variantsOf.set(key, []);
    variantsOf.get(key).push(variant);
  }

  const vintageSoldOut = products
    .filter((product) => product.condition === "vintage")
    .flatMap((product) => variantsOf.get(String(product._id)) || [])
    .filter((variant) => variant.stock === 0)
    .map((variant) => variant._id);

  const vintageOnSale = products
    .filter((product) => product.condition === "vintage")
    .flatMap((product) => variantsOf.get(String(product._id)) || [])
    .filter((variant) => variant.stock > 0)
    .map((variant) => variant._id);

  const [soldAt, units, newArrivalDays, held] = await Promise.all([
    soldDates(vintageSoldOut),
    recentUnits(products.map((product) => product._id)),
    getNewArrivalDays(),
    liveHolds(vintageOnSale),
  ]);

  const now = Date.now();
  const newSince = now - newArrivalDays * DAY;
  const entries = [];

  for (const product of products) {
    const own = variantsOf.get(String(product._id)) || [];
    if (!own.length) continue;

    const stock = own.reduce((sum, variant) => sum + variant.stock, 0);
    let sold = null;
    if (product.condition === "vintage" && stock === 0) {
      const at = soldAt.get(String(own[0]._id));
      if (!at || now - at.getTime() > SOLD_SHOWN_DAYS * DAY) continue;
      sold = at;
    }

    entries.push({
      ...product,
      maker: makerById.get(String(product.watch.makerId)),
      variants: own,
      stock,
      sold,
      // Someone is checking out with this vintage piece (M11 Part 4).
      reserved: product.condition === "vintage" && own.some((variant) => held.has(String(variant._id))),
      isNew: Boolean(product.isNewArrival) || product.createdAt.getTime() >= newSince,
      isBestSeller: Boolean(product.bestSellerOverride) || (product.soldCount || 0) >= BEST_SELLER_MIN_SOLD,
      recentUnits: units.get(String(product._id)) || 0,
    });
  }

  return { makers, entries };
};

/** A watch's main photo: its own first photo, else a dial colour's (in stock first). */
const photoOf = (entry) =>
  entry.images?.[0] ||
  [...(entry.variants || [])].sort((a, b) => (b.stock > 0) - (a.stock > 0)).find((variant) => variant.images?.[0])?.images[0] ||
  null;

/** One badge at most, and only true ones: sold, stock, sales, newness. */
const badgeOf = (entry) => {
  if (entry.sold) return { type: "sold", label: "Sold" };
  if (entry.reserved) return { type: "reserved", label: "Reserved" };
  if (entry.stock === 0) return { type: "out", label: "Out of stock" };
  if (entry.condition === "new" && entry.stock <= FEW_LEFT) return { type: "few", label: `Only ${entry.stock} left` };
  if (entry.isBestSeller) return { type: "best", label: "Best seller" };
  if (entry.recentUnits >= TRENDING_MIN_UNITS) return { type: "trending", label: "Trending" };
  if (entry.isNew) return { type: "new", label: entry.condition === "vintage" ? "Just in" : "New" };
  return null;
};

/** The card: price, MRP and photo from the best matching dial colour. */
const cardOf = (entry, matching = entry.variants, { pickDial = false } = {}) => {
  const byPrice = [...matching].sort((a, b) => a.price - b.price);
  const shown = byPrice.find((variant) => variant.stock > 0) || byPrice[0];
  const prices = new Set(matching.map((variant) => variant.price));
  const vintage = entry.watch.vintage;

  return {
    _id: entry._id,
    name: entry.name,
    slug: entry.slug,
    condition: entry.condition,
    image: (pickDial && shown.images?.[0]) || entry.images?.[0] || shown.images?.[0] || photoOf(entry),
    maker: { _id: entry.maker._id, name: entry.maker.name, slug: entry.maker.slug, isAuthorised: entry.maker.isAuthorised },
    gender: entry.watch.gender,
    referenceNumber: entry.watch.referenceNumber || "",
    caseSizeMm: entry.watch.caseSizeMm,
    price: shown.price,
    compareAtPrice: shown.compareAtPrice > shown.price ? shown.compareAtPrice : null,
    discountPercent: discountOf(shown),
    priceVaries: prices.size > 1,
    variantId: pickDial ? shown._id : null,
    dialColours: [...new Set(entry.variants.map((variant) => variant.dialColour).filter(Boolean))],
    inStock: entry.stock > 0,
    sold: Boolean(entry.sold),
    reserved: Boolean(entry.reserved),
    ratingAvg: entry.ratingAvg || 0,
    ratingCount: entry.ratingCount || 0,
    badge: badgeOf(entry),
    vintage: vintage ? { grade: vintage.grade, year: vintage.year || null, decade: decadeOf(vintage), boxAndPapers: vintage.boxAndPapers || null } : null,
  };
};

const searchMatcher = (search) => {
  const patterns = search ? searchWords(search).map(wordPattern) : [];
  if (search && !patterns.length) return () => false;
  return (entry) => {
    if (!patterns.length) return true;
    // Name, reference, brand and collection, plus the words people search by:
    // the type (vintage), movement (automatic), display, strap and dial colours.
    const text = [
      entry.name,
      entry.watch.referenceNumber,
      entry.maker.name,
      entry.watch.collectionName,
      entry.shortDescription,
      entry.condition,
      entry.watch.movement,
      entry.watch.displayType,
      entry.watch.strapMaterial,
      entry.watch.gender,
      ...entry.variants.map((variant) => variant.dialColour),
    ]
      .filter(Boolean)
      .join(" ");
    return patterns.every((pattern) => pattern.test(text));
  };
};

const productPasses = (entry, filters, except) =>
  PRODUCT_FILTERS.every((filter) => filter.key === except || !filters[filter.key] || filter.of(entry).some((value) => filters[filter.key].includes(value)));

const variantPasses = (variant, filters, except) =>
  (!filters.inStock || variant.stock > 0) &&
  VARIANT_FILTERS.every((filter) => filter.key === except || !filters[filter.key] || filter.of(variant).some((value) => filters[filter.key].includes(value)));

/** Each filter's options with how many watches each would give (with every other filter applied). */
const facetsOf = (entries, filters, context) =>
  FILTERS.map((filter) => {
    const counts = new Map();
    const labels = new Map();
    if (filter.labelOf) {
      for (const entry of entries) for (const value of filter.of(entry)) labels.set(value, filter.labelOf(entry));
    }
    for (const entry of entries) {
      if (!productPasses(entry, filters, filter.key)) continue;
      let values;
      if (filter.level === "variant") {
        values = new Set(entry.variants.filter((variant) => variantPasses(variant, filters, filter.key)).flatMap(filter.of));
      } else {
        if (!entry.variants.some((variant) => variantPasses(variant, filters))) continue;
        values = new Set(filter.of(entry));
      }
      for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    }

    const selected = filters[filter.key] || [];
    const known = filter.options
      ? filter.options(context).map(({ value, label, hex }) => option(value, label, hex ? { hex } : {}))
      : [...labels.entries()].map(([value, label]) => option(value, label)).sort((a, b) => (filter.sort === "value" ? a.value.localeCompare(b.value) : a.label.localeCompare(b.label)));

    const options = known
      .map((item) => ({ ...item, count: counts.get(item.value) || 0, selected: selected.includes(item.value) }))
      .filter((item) => item.count > 0 || item.selected);

    return { key: filter.key, label: filter.label, single: Boolean(filter.single), options };
  });

const flag = (value) => (value ? 1 : 0);

const SORTERS = {
  featured: (a, b) => flag(b.entry.isFeatured) - flag(a.entry.isFeatured) || flag(b.entry.isBestSeller) - flag(a.entry.isBestSeller) || b.entry.createdAt - a.entry.createdAt,
  newest: (a, b) => b.entry.createdAt - a.entry.createdAt,
  price_asc: (a, b) => a.card.price - b.card.price,
  price_desc: (a, b) => b.card.price - a.card.price,
  best_selling: (a, b) => flag(b.entry.isBestSeller) - flag(a.entry.isBestSeller) || (b.entry.soldCount || 0) - (a.entry.soldCount || 0),
  top_rated: (a, b) => b.card.ratingAvg - a.card.ratingAvg || b.card.ratingCount - a.card.ratingCount,
  discount: (a, b) => b.card.discountPercent - a.card.discountPercent,
};

/**
 * GET /api/reborn/watches. `filters` holds each filter key as a list of
 * values (any of them matches); `search`, `inStock`, `sort`, `page`, `limit`.
 * Sold and out-of-stock watches come after the ones you can buy.
 */
const listWatches = async ({ filters = {}, search, inStock = false, sort = "featured", page = 1, limit = 24 }) => {
  const { makers, entries } = await loadCatalogue();
  const active = { ...filters, inStock };
  const matchesSearch = searchMatcher(search);
  const searched = entries.filter(matchesSearch);

  const pickDial = Boolean(filters.dialColour?.length);
  const rows = [];
  for (const entry of searched) {
    if (!productPasses(entry, active)) continue;
    const matching = entry.variants.filter((variant) => variantPasses(variant, active));
    if (!matching.length) continue;
    rows.push({ entry, card: cardOf(entry, matching, { pickDial }) });
  }

  const order = SORTERS[sort] || SORTERS.featured;
  rows.sort((a, b) => flag(b.card.inStock) - flag(a.card.inStock) || order(a, b) || String(a.entry._id).localeCompare(String(b.entry._id)));

  const total = rows.length;
  return {
    items: rows.slice((page - 1) * limit, page * limit).map((row) => row.card),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      sort,
      facets: facetsOf(searched, active, { makers }),
    },
  };
};

const countsOf = (entries) => ({
  new: entries.filter((entry) => entry.condition === "new").length,
  vintage: entries.filter((entry) => entry.condition === "vintage" && !entry.sold).length,
});

const makerCard = (maker, entries) => {
  const own = entries.filter((entry) => String(entry.maker._id) === String(maker._id));
  return {
    _id: maker._id,
    name: maker.name,
    slug: maker.slug,
    description: maker.description || "",
    logo: maker.logo || null,
    banner: maker.banner || null,
    // Its own tile photo, else the newest watch of the brand with a photo.
    tileImage:
      maker.tileImage ||
      [...own].sort((a, b) => b.createdAt - a.createdAt).map(photoOf).find(Boolean) ||
      null,
    isAuthorised: maker.isAuthorised,
    countryOfOrigin: maker.countryOfOrigin || null,
    counts: countsOf(own),
  };
};

/** The photo of the newest watch in the list that has one. */
const newestImage = (list) => [...list].sort((a, b) => b.createdAt - a.createdAt).map(photoOf).find(Boolean) || null;

/** GET /api/reborn/home: brands, new arrivals, best sellers, vintage picks and the home tiles. */
const getHome = async () => {
  const [{ makers, entries }, { rebornHomeSections }] = await Promise.all([loadCatalogue(), getSettings()]);
  const available = entries.filter((entry) => entry.stock > 0);
  const newOnes = available.filter((entry) => entry.condition === "new");
  // As many as the admin chose for that section (Homepage → Watches).
  const sizeOf = (type) => rebornHomeSections.find((section) => section.type === type)?.limit ?? 8;
  const pick = (list, sorter, type) => [...list].sort(sorter).slice(0, sizeOf(type)).map((entry) => cardOf(entry));

  return {
    counts: countsOf(entries),
    // For the New and Vintage cards when the admin has not chosen photos.
    cardImages: {
      new: newestImage(newOnes),
      vintage: newestImage(available.filter((entry) => entry.condition === "vintage")),
    },
    makers: makers.map((maker) => makerCard(maker, entries)).filter((maker) => maker.counts.new + maker.counts.vintage > 0),
    newArrivals: pick(newOnes, (a, b) => flag(b.isNew) - flag(a.isNew) || b.createdAt - a.createdAt, "new_arrivals"),
    bestSellers: pick(
      newOnes.filter((entry) => entry.isBestSeller || entry.recentUnits >= TRENDING_MIN_UNITS),
      (a, b) => (b.soldCount || 0) - (a.soldCount || 0),
      "best_sellers"
    ),
    vintagePicks: pick(available.filter((entry) => entry.condition === "vintage"), (a, b) => b.createdAt - a.createdAt, "vintage_picks"),
    tiles: await liveTiles("reborn-home"),
  };
};

/** GET /api/reborn/brands: every active brand with watches on sale. */
const listBrands = async () => {
  const { makers, entries } = await loadCatalogue();
  return makers.map((maker) => makerCard(maker, entries)).filter((maker) => maker.counts.new + maker.counts.vintage > 0);
};

/** GET /api/reborn/brands/:slug */
const getBrand = async (slug) => {
  const { makers, entries } = await loadCatalogue();
  const maker = makers.find((item) => item.slug === slug);
  if (!maker) throw new AppError("Brand not found", 404);
  return makerCard(maker, entries);
};

/**
 * "Recommended for you": other watches you can buy now, closest first:
 * same type (new or vintage), same brand, similar price, same gender.
 */
const recommendationsFor = (watch, entries, size = 8) => {
  const price = Math.min(...watch.variants.map((variant) => variant.price));
  const score = (entry) => {
    const own = Math.min(...entry.variants.map((variant) => variant.price));
    return (
      (entry.condition === watch.condition ? 3 : 0) +
      (String(entry.maker._id) === String(watch.maker._id) ? 2 : 0) +
      (Math.abs(own - price) <= price * 0.4 ? 1 : 0) +
      (entry.watch.gender === watch.watch.gender || entry.watch.gender === "unisex" ? 1 : 0)
    );
  };
  return entries
    .filter((entry) => String(entry._id) !== String(watch._id) && entry.stock > 0)
    .map((entry) => ({ entry, score: score(entry) }))
    .sort((a, b) => b.score - a.score || (b.entry.soldCount || 0) - (a.entry.soldCount || 0) || b.entry.createdAt - a.entry.createdAt)
    .slice(0, size)
    .map(({ entry }) => cardOf(entry));
};

/**
 * "Customers also bought": what else was in the counted orders that had
 * this watch (gifts left out), most often first. Real orders only, so a
 * new watch has none.
 */
const alsoBoughtWith = async (productId, entries) => {
  const rows = await Order.aggregate([
    { $match: { ...COUNTED_ORDERS, "items.productId": productId } },
    { $unwind: "$items" },
    { $match: { "items.productId": { $ne: productId }, "items.isGift": { $ne: true } } },
    { $group: { _id: "$items.productId", orders: { $sum: 1 } } },
    { $sort: { orders: -1, _id: 1 } },
    { $limit: 16 },
  ]);
  const ids = rows.map((row) => String(row._id));
  const byId = new Map(entries.map((entry) => [String(entry._id), entry]));
  const watches = ids.filter((id) => byId.has(id) && byId.get(id).stock > 0).slice(0, 8).map((id) => cardOf(byId.get(id)));
  const strapIds = ids.filter((id) => !byId.has(id));
  const straps = strapIds.length ? (await searchProducts({ ids: strapIds, limit: 8, inStock: true })).items : [];
  const order = new Map(strapIds.map((id, index) => [id, index]));
  straps.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  return { watches, straps };
};

/**
 * GET /api/reborn/watches/:slug: one watch with its brand, lug width and
 * active dial colours, the straps that fit it, recommendations, what was
 * bought with it, and how many sold this week (shown only from 5).
 * A sold vintage piece still opens, marked sold.
 */
const getWatchBySlug = async (slug) => {
  const product = await Product.findOne({ ...WATCHES, slug, isActive: true })
    .populate([
      { path: "watch.makerId", select: "name slug description isAuthorised countryOfOrigin isActive logo" },
      { path: "watch.lugWidthId", select: "value unit label" },
    ])
    .lean();
  if (!product || !product.watch?.makerId?.isActive) throw new AppError("Watch not found", 404);

  const variants = await ProductVariant.find({ productId: product._id, isActive: true })
    .select("sku dialColour price compareAtPrice stock images")
    .sort({ createdAt: 1 })
    .lean();
  if (!variants.length) throw new AppError("Watch not found", 404);

  const stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
  const soldAt = product.condition === "vintage" && stock === 0 ? (await soldDates([variants[0]._id])).get(String(variants[0]._id)) || null : null;

  const { makerId: maker, ...watch } = product.watch;
  const { entries } = await loadCatalogue();
  const self = { ...product, maker, watch, variants };
  const [straps, alsoBought, units] = await Promise.all([
    strapsForWatch({ watchModelId: watch.watchModelId, lugWidthId: watch.lugWidthId?._id }),
    alsoBoughtWith(product._id, entries),
    recentUnits([product._id]),
  ]);
  const weekUnits = units.get(String(product._id)) || 0;
  const reserved = product.condition === "vintage" && stock > 0 && (await liveHolds(variants.map((variant) => variant._id))).size > 0;

  return {
    _id: product._id,
    kind: "watch",
    name: product.name,
    slug: product.slug,
    description: product.description,
    shortDescription: product.shortDescription || "",
    images: product.images,
    condition: product.condition,
    ratingAvg: product.ratingAvg || 0,
    ratingCount: product.ratingCount || 0,
    maker,
    watch,
    variants,
    inStock: stock > 0,
    sold: Boolean(soldAt),
    soldAt,
    boughtThisWeek: weekUnits >= TRENDING_MIN_UNITS ? weekUnits : null,
    reserved,
    straps,
    recommended: recommendationsFor(self, entries),
    alsoBought,
  };
};

module.exports = {
  FILTERS,
  FILTER_KEYS,
  SORTS,
  PRICE_RANGES,
  DIAL_SIZES,
  SOLD_SHOWN_DAYS,
  TRENDING_MIN_UNITS,
  soldDates,
  listWatches,
  getHome,
  listBrands,
  getBrand,
  getWatchBySlug,
};
