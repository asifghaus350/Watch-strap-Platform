const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const AppError = require("../../errors/AppError");

const assertActiveBrand = async (brandId) => {
  if (!(await WatchBrand.exists({ _id: brandId, isActive: true }))) {
    throw new AppError("Watch brand not found", 404);
  }
};

const getSeriesByBrand = async (brandId) => {
  await assertActiveBrand(brandId);

  return WatchSeries.find({ brandId, isActive: true }).sort({ name: 1 }).lean();
};

const createSeriesForBrand = async (brandId, { name, slug }) => {
  await assertActiveBrand(brandId);

  if (await WatchSeries.exists({ brandId, slug })) {
    throw new AppError("Watch series with this slug already exists for this brand", 409);
  }

  return WatchSeries.create({ brandId, name, slug });
};

module.exports = {
  getSeriesByBrand,
  createSeriesForBrand,
};
