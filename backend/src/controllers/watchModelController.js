const watchModelService = require("../services/watchModelService");

const getWatchModels = async (req, res, next) => {
  try {
    const models = await watchModelService.getWatchModels(req.query);

    res.status(200).json({
      success: true,
      data: models,
    });
  } catch (error) {
    next(error);
  }
};

const createWatchModel = async (req, res, next) => {
  try {
    const model = await watchModelService.createWatchModel(req.body);

    res.status(201).json({
      success: true,
      message: "Watch model created successfully",
      data: model,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWatchModels,
  createWatchModel,
};