const mongoose = require("mongoose");

const WatchBrand = require("../models/WatchBrand");
const WatchSeries = require("../models/WatchSeries");

const getSeriesByBrand = async (brandId) => {
  if (!mongoose.Types.ObjectId.isValid(brandId)) {
    const error = new Error("Invalid watch brand ID");
    error.statusCode = 400;
    throw error;
  }

  const brandExists = await WatchBrand.exists({
    _id: brandId,
    isActive: true,
  });

  if (!brandExists) {
    const error = new Error("Watch brand not found");
    error.statusCode = 404;
    throw error;
  }

  return WatchSeries.find({
    brandId,
    isActive: true,
  })
    .sort({ name: 1 })
    .lean();
};

const createSeriesForBrand = async (brandId, seriesData) => {
  const { name, slug } = seriesData;

  if (!mongoose.Types.ObjectId.isValid(brandId)) {
    const error = new Error("Invalid watch brand ID");
    error.statusCode = 400;
    throw error;
  }

  const brandExists = await WatchBrand.exists({
    _id: brandId,
    isActive: true,
  });

  if (!brandExists) {
    const error = new Error("Watch brand not found");
    error.statusCode = 404;
    throw error;
  }

  const existingSeries = await WatchSeries.findOne({
    brandId,
    slug,
  });

  if (existingSeries) {
    const error = new Error(
      "Watch series with this slug already exists for this brand"
    );
    error.statusCode = 409;
    throw error;
  }

  return WatchSeries.create({
    brandId,
    name,
    slug,
  });
};

module.exports = {
  getSeriesByBrand,
  createSeriesForBrand,
};