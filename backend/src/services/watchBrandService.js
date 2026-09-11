const WatchBrand = require("../models/WatchBrand");

const getWatchBrands = async () => {
  return WatchBrand.find({ isActive: true })
    .sort({ name: 1 })
    .lean();
};

const createWatchBrand = async (brandData) => {
  const { name, slug, logo } = brandData;

  const existingBrand = await WatchBrand.findOne({ slug });

  if (existingBrand) {
    const error = new Error("Watch brand with this slug already exists");
    error.statusCode = 409;
    throw error;
  }

  return WatchBrand.create({
    name,
    slug,
    logo: logo || null,
  });
};

module.exports = {
  getWatchBrands,
  createWatchBrand,
};