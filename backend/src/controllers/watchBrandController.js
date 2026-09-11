const watchBrandService = require("../services/watchBrandService");

const getWatchBrands = async (req, res, next) => {
  try {
    const brands = await watchBrandService.getWatchBrands();

    res.status(200).json({
      success: true,
      data: brands,
    });
  } catch (error) {
    next(error);
  }
};

const createWatchBrand = async (req, res, next) => {
  try {
    const brand = await watchBrandService.createWatchBrand(req.body);

    res.status(201).json({
      success: true,
      message: "Watch brand created successfully",
      data: brand,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWatchBrands,
  createWatchBrand,
};