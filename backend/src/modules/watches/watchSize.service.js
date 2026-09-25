const WatchModel = require("../../models/WatchModel");
const WatchSize = require("../../models/WatchSize");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");

const assertActiveModel = async (modelId) => {
  if (!(await WatchModel.exists({ _id: modelId, isActive: true }))) {
    throw new AppError("Watch model not found", 404);
  }
};

const getSizesByModel = async (modelId) => {
  await assertActiveModel(modelId);

  return WatchSize.find({ modelId, isActive: true })
    .populate({ path: "lugWidthId", select: "value unit label" })
    .sort({ label: 1 })
    .lean();
};

const createSizeForModel = async (modelId, { label, dimensions, lugWidthId }) => {
  await assertActiveModel(modelId);

  if (lugWidthId && !(await LugWidth.exists({ _id: lugWidthId, isActive: true }))) {
    throw new AppError("Lug width not found", 404);
  }

  if (await WatchSize.exists({ modelId, label, isActive: true })) {
    throw new AppError("Watch size with this label already exists for this model", 409);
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
