const watchModelService = require("./watchModel.service");
const { sendSuccess } = require("../../utils/response");

const getWatchModels = async (req, res) => {
  const data = await watchModelService.getWatchModels({ seriesId: req.query.seriesId });
  sendSuccess(res, { message: "Watch models retrieved successfully", data });
};

const createWatchModel = async (req, res) => {
  const data = await watchModelService.createWatchModel(req.body);
  sendSuccess(res, { status: 201, message: "Watch model created successfully", data });
};

module.exports = {
  getWatchModels,
  createWatchModel,
};
