const ProductVariant = require("../../models/ProductVariant");
const SavedWatch = require("../../models/SavedWatch");
const AppError = require("../../errors/AppError");
const { watchLabel } = require("../../utils/watchLabel");
const { resolveWatch, findLugWidth, variantFitsWatch } = require("../compatibility/finder.service");

// Watches one customer can save.
const MAX_WATCHES = 10;

const POPULATE = [
  { path: "brandId", select: "name slug type compatibilityMode isActive" },
  { path: "seriesId", select: "name slug isActive" },
  { path: "modelId", select: "name slug image isActive" },
  { path: "sizeId", select: "label lugWidthId isActive", populate: { path: "lugWidthId", select: "label value unit" } },
  { path: "lugWidthId", select: "label value unit isActive" },
];

/** The populated document as the watch the finder understands. */
const asWatch = (saved) => ({
  brand: saved.brandId ?? undefined,
  series: saved.seriesId ?? undefined,
  model: saved.modelId ?? undefined,
  size: saved.sizeId ? { ...saved.sizeId, lugWidthId: saved.sizeId.lugWidthId?._id ?? null } : undefined,
});

/** What the storefront needs: names to show, slugs to open Find My Strap. */
const present = (saved) => {
  const brand = saved.brandId;
  const name = watchLabel({ brand: brand?.name, series: saved.seriesId?.name, model: saved.modelId?.name, size: saved.sizeId?.label });
  const lugWidth = saved.lugWidthId ?? saved.sizeId?.lugWidthId ?? null;
  const available = [brand, saved.seriesId, saved.modelId, saved.sizeId, saved.lugWidthId].every((doc) => !doc || doc.isActive !== false);

  return {
    _id: saved._id,
    nickname: saved.nickname,
    label: name || `Watch with ${lugWidth?.label ?? "unknown"} lugs`,
    brand: brand ? { name: brand.name, slug: brand.slug, type: brand.type, compatibilityMode: brand.compatibilityMode } : null,
    series: saved.seriesId ? { name: saved.seriesId.name, slug: saved.seriesId.slug } : null,
    model: saved.modelId ? { name: saved.modelId.name, slug: saved.modelId.slug, image: saved.modelId.image ?? null } : null,
    size: saved.sizeId ? { label: saved.sizeId.label } : null,
    lugWidth: lugWidth ? { label: lugWidth.label } : null,
    // The Find My Strap query for this watch.
    finder: Object.fromEntries(
      Object.entries({
        brand: brand?.slug,
        series: saved.seriesId?.slug,
        model: saved.modelId?.slug,
        size: saved.sizeId?.label,
        lugWidth: saved.lugWidthId?.label,
      }).filter(([, value]) => value)
    ),
    available,
    createdAt: saved.createdAt,
  };
};

const listWatches = async (userId) => {
  const watches = await SavedWatch.find({ userId }).sort({ createdAt: 1 }).populate(POPULATE).lean();
  return watches.map(present);
};

/** Turns { brand, series, model, size } slugs and/or a lug width into ids. */
const resolveSelection = async ({ brand, series, model, size, lugWidth }) => {
  if (!brand && !lugWidth) throw new AppError("Choose a watch brand or a lug width", 400);
  const watch = await resolveWatch({ brand, series, model, size });
  const width = lugWidth ? await findLugWidth(lugWidth) : null;
  return {
    brandId: watch.brand?._id ?? null,
    seriesId: watch.series?._id ?? null,
    modelId: watch.model?._id ?? null,
    sizeId: watch.size?._id ?? null,
    lugWidthId: width?._id ?? null,
  };
};

const addWatch = async (userId, { nickname = "", ...selection }) => {
  const ids = await resolveSelection(selection);
  if ((await SavedWatch.countDocuments({ userId })) >= MAX_WATCHES) {
    throw new AppError(`You can save up to ${MAX_WATCHES} watches. Remove one first.`, 400);
  }
  if (await SavedWatch.exists({ userId, ...ids })) throw new AppError("This watch is already in My Watches", 409);

  const saved = await SavedWatch.create({ userId, nickname, ...ids });
  return present(await SavedWatch.findById(saved._id).populate(POPULATE).lean());
};

const renameWatch = async (userId, watchId, { nickname }) => {
  const saved = await SavedWatch.findOneAndUpdate({ _id: watchId, userId }, { nickname }, { returnDocument: "after" })
    .populate(POPULATE)
    .lean();
  if (!saved) throw new AppError("Watch not found", 404);
  return present(saved);
};

const removeWatch = async (userId, watchId) => {
  const saved = await SavedWatch.findOneAndDelete({ _id: watchId, userId });
  if (!saved) throw new AppError("Watch not found", 404);
  return { _id: saved._id };
};

/**
 * Does a strap variant fit each saved watch? `fits` is true or false, or
 * null when we cannot tell (for example a model with several lug widths
 * and no size chosen).
 */
const fitsForVariant = async (userId, variantId) => {
  const variant = await ProductVariant.findOne({ _id: variantId, isActive: true }).select("lugWidthId fitting").lean();
  if (!variant) throw new AppError("Variant not found", 404);

  const watches = await SavedWatch.find({ userId }).sort({ createdAt: 1 }).populate(POPULATE).lean();
  return Promise.all(
    watches.map(async (saved) => {
      const shown = present(saved);
      if (!shown.available) return { watch: shown, fits: null };
      const fits = await variantFitsWatch(variant, asWatch(saved), saved.lugWidthId?.label);
      return { watch: shown, fits };
    })
  );
};

module.exports = { MAX_WATCHES, listWatches, addWatch, renameWatch, removeWatch, fitsForVariant };
