const WatchBrand = require("../../models/WatchBrand");
const AppError = require("../../errors/AppError");

const getWatchBrands = async () => {
  return WatchBrand.find({ isActive: true }).sort({ name: 1 }).lean();
};

const createWatchBrand = async ({ name, slug, logo }) => {
  if (await WatchBrand.exists({ slug })) {
    throw new AppError("Watch brand with this slug already exists", 409);
  }

  return WatchBrand.create({ name, slug, logo: logo || null });
};

module.exports = {
  getWatchBrands,
  createWatchBrand,
};
