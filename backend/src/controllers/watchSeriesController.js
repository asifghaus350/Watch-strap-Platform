const watchSeriesService = require("../services/watchSeriesService");

const getSeriesByBrand = async (req, res, next) => {
  try {
    const { id } = req.params;

    const series = await watchSeriesService.getSeriesByBrand(id);

    res.status(200).json({
      success: true,
      data: series,
    });
  } catch (error) {
    next(error);
  }
};

const createSeriesForBrand = async (req, res, next) => {
  try {
    const { id } = req.params;

    const series = await watchSeriesService.createSeriesForBrand(
      id,
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Watch series created successfully",
      data: series,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSeriesByBrand,
  createSeriesForBrand,
};