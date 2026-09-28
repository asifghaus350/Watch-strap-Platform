const watchModelService = require("./watchModel.service");
const { wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

// GET /api/watch-models?seriesId=
const getWatchModels = async (req, res) => {
  const data = await watchModelService.getWatchModels({
    seriesId: req.query.seriesId,
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Watch models retrieved successfully", data });
};

// GET /api/watch-series/:id/models
const getModelsBySeries = async (req, res) => {
  const data = await watchModelService.getWatchModels({
    seriesId: req.params.id,
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Watch models retrieved successfully", data });
};

const createWatchModel = async (req, res) => {
  const data = await watchModelService.createWatchModel(req.body);
  sendSuccess(res, { status: 201, message: "Watch model created successfully", data });
};

module.exports = {
  getWatchModels,
  getModelsBySeries,
  createWatchModel,
};
