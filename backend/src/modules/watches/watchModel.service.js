const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const AppError = require("../../errors/AppError");
const createWatchCrud = require("./watchCrud");
const { updateWatchModelRules } = require("./watchModel.validator");

const SERIES_POPULATE = {
  path: "seriesId",
  select: "name slug brandId",
  populate: { path: "brandId", select: "name slug" },
};

/**
 * GET /api/watch-models?seriesId= and GET /api/watch-series/:id/models.
 * With a seriesId the series must exist (404 otherwise), so the Find My
 * Strap picker can tell "unknown series" from "no models yet".
 */
const getWatchModels = async ({ seriesId, includeInactive = false } = {}) => {
  const query = {};
  if (!includeInactive) query.isActive = true;

  if (seriesId) {
    const seriesQuery = { _id: seriesId };
    if (!includeInactive) seriesQuery.isActive = true;

    if (!(await WatchSeries.exists(seriesQuery))) {
      throw new AppError("Watch series not found", 404);
    }

    query.seriesId = seriesId;
  }

  return WatchModel.find(query).populate(SERIES_POPULATE).sort({ name: 1 }).lean();
};

const createWatchModel = async ({ seriesId, name, slug, image }) => {
  if (!(await WatchSeries.exists({ _id: seriesId, isActive: true }))) {
    throw new AppError("Watch series not found", 404);
  }

  if (await WatchModel.exists({ seriesId, slug })) {
    throw new AppError("Watch model with this slug already exists for this series", 409);
  }

  return WatchModel.create({ seriesId, name, slug, image: image || null });
};

// GET /api/watch-models/:id, PUT /:id, PATCH /:id/status
const crud = createWatchCrud({
  Model: WatchModel,
  label: "Watch model",
  parent: { field: "seriesId", Model: WatchSeries, label: "Watch series" },
  uniqueKey: ["seriesId", "slug"],
  updateRules: updateWatchModelRules,
});

module.exports = {
  crud,
  getWatchModels,
  createWatchModel,
};
