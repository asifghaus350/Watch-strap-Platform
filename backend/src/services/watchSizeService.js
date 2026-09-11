const mongoose = require("mongoose");

const WatchModel = require("../models/WatchModel");
const WatchSize = require("../models/WatchSize");

const getSizesByModel = async (modelId) => {
  if (!mongoose.Types.ObjectId.isValid(modelId)) {
    const error = new Error("Invalid watch model ID");
    error.statusCode = 400;
    throw error;
  }

  const modelExists = await WatchModel.exists({
    _id: modelId,
    isActive: true,
  });

  if (!modelExists) {
    const error = new Error("Watch model not found");
    error.statusCode = 404;
    throw error;
  }

  return WatchSize.find({
    modelId,
    isActive: true,
  })
    .populate({
      path: "lugWidthId",
      select: "value unit label",
    })
    .sort({ label: 1 })
    .lean();
};

module.exports = {
  getSizesByModel,
};