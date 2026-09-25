const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const AppError = require("../../errors/AppError");

const getWatchModels = async ({ seriesId } = {}) => {
  const query = { isActive: true };

  if (seriesId) query.seriesId = seriesId;

  return WatchModel.find(query)
    .populate({
      path: "seriesId",
      select: "name slug brandId",
      populate: { path: "brandId", select: "name slug" },
    })
    .sort({ name: 1 })
    .lean();
};

const createWatchModel = async ({ seriesId, name, slug }) => {
  if (!(await WatchSeries.exists({ _id: seriesId, isActive: true }))) {
    throw new AppError("Watch series not found", 404);
  }

  if (await WatchModel.exists({ seriesId, slug })) {
    throw new AppError("Watch model with this slug already exists for this series", 409);
  }

  return WatchModel.create({ seriesId, name, slug });
};

module.exports = {
  getWatchModels,
  createWatchModel,
};
