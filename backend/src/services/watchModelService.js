const mongoose = require("mongoose");

const WatchSeries = require("../models/WatchSeries");
const WatchModel = require("../models/WatchModel");

const getWatchModels = async (filters = {}) => {
  const query = {
    isActive: true,
  };

  if (filters.seriesId) {
    if (!mongoose.Types.ObjectId.isValid(filters.seriesId)) {
      const error = new Error("Invalid watch series ID");
      error.statusCode = 400;
      throw error;
    }

    query.seriesId = filters.seriesId;
  }

  return WatchModel.find(query)
    .populate({
      path: "seriesId",
      select: "name slug brandId",
      populate: {
        path: "brandId",
        select: "name slug",
      },
    })
    .sort({ name: 1 })
    .lean();
};

const createWatchModel = async (modelData) => {
  const { seriesId, name, slug } = modelData;

  if (!mongoose.Types.ObjectId.isValid(seriesId)) {
    const error = new Error("Invalid watch series ID");
    error.statusCode = 400;
    throw error;
  }

  const seriesExists = await WatchSeries.exists({
    _id: seriesId,
    isActive: true,
  });

  if (!seriesExists) {
    const error = new Error("Watch series not found");
    error.statusCode = 404;
    throw error;
  }

  const existingModel = await WatchModel.findOne({
    seriesId,
    slug,
  });

  if (existingModel) {
    const error = new Error(
      "Watch model with this slug already exists for this series"
    );
    error.statusCode = 409;
    throw error;
  }

  return WatchModel.create({
    seriesId,
    name,
    slug,
  });
};

module.exports = {
  getWatchModels,
  createWatchModel,
};