const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const AppError = require("../../errors/AppError");
const createWatchCrud = require("./watchCrud");
const { updateWatchSeriesRules } = require("./watchSeries.validator");

/** Admins may browse under an inactive brand; everyone else gets 404. */
const assertBrand = async (brandId, includeInactive) => {
  const query = { _id: brandId };
  if (!includeInactive) query.isActive = true;

  if (!(await WatchBrand.exists(query))) {
    throw new AppError("Watch brand not found", 404);
  }
};

const getSeriesByBrand = async (brandId, { includeInactive = false } = {}) => {
  await assertBrand(brandId, includeInactive);

  const query = { brandId };
  if (!includeInactive) query.isActive = true;

  return WatchSeries.find(query).sort({ name: 1 }).lean();
};

const createSeriesForBrand = async (brandId, { name, slug }) => {
  await assertBrand(brandId, false);

  if (await WatchSeries.exists({ brandId, slug })) {
    throw new AppError("Watch series with this slug already exists for this brand", 409);
  }

  return WatchSeries.create({ brandId, name, slug });
};

// GET /api/watch-series/:id, PUT /:id, PATCH /:id/status
const crud = createWatchCrud({
  Model: WatchSeries,
  label: "Watch series",
  parent: { field: "brandId", Model: WatchBrand, label: "Watch brand" },
  uniqueKey: ["brandId", "slug"],
  updateRules: updateWatchSeriesRules,
});

module.exports = {
  crud,
  getSeriesByBrand,
  createSeriesForBrand,
};
