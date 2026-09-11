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

module.exports = {
  getSeriesByBrand,
};