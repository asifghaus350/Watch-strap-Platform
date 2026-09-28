const watchSeriesService = require("./watchSeries.service");
const { wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const getSeriesByBrand = async (req, res) => {
  const data = await watchSeriesService.getSeriesByBrand(req.params.id, {
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Watch series retrieved successfully", data });
};

const createSeriesForBrand = async (req, res) => {
  const data = await watchSeriesService.createSeriesForBrand(req.params.id, req.body);
  sendSuccess(res, { status: 201, message: "Watch series created successfully", data });
};

module.exports = {
  getSeriesByBrand,
  createSeriesForBrand,
};
