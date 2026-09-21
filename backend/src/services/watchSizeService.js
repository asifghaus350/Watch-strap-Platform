const mongoose = require("mongoose");

const WatchModel = require("../models/WatchModel");
const WatchSize = require("../models/WatchSize");
const LugWidth = require("../models/LugWidth");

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

const createSizeForModel = async (modelId, sizeData) => {
  const {
    label,
    dimensions,
    lugWidthId,
  } = sizeData;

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

  if (lugWidthId) {
    const lugWidthExists = await LugWidth.exists({
      _id: lugWidthId,
      isActive: true,
    });

    if (!lugWidthExists) {
      const error = new Error("Lug width not found");
      error.statusCode = 404;
      throw error;
    }
  }

  const existingSize = await WatchSize.findOne({
    modelId,
    label,
    isActive: true,
  });

  if (existingSize) {
    const error = new Error(
      "Watch size with this label already exists for this model"
    );
    error.statusCode = 409;
    throw error;
  }

  return WatchSize.create({
    modelId,
    label,
    dimensions: dimensions || null,
    lugWidthId: lugWidthId || null,
  });
};

module.exports = {
  getSizesByModel,
  createSizeForModel,
};