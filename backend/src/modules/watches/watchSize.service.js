const WatchModel = require("../../models/WatchModel");
const WatchSize = require("../../models/WatchSize");
const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");
const createWatchCrud = require("./watchCrud");
const { updateWatchSizeRules } = require("./watchSize.validator");

const assertModel = async (modelId, includeInactive) => {
  const query = { _id: modelId };
  if (!includeInactive) query.isActive = true;

  if (!(await WatchModel.exists(query))) {
    throw new AppError("Watch model not found", 404);
  }
};

const assertActiveLugWidth = async (lugWidthId) => {
  if (lugWidthId && !(await LugWidth.exists({ _id: lugWidthId, isActive: true }))) {
    throw new AppError("Lug width not found", 404);
  }
};

const getSizesByModel = async (modelId, { includeInactive = false } = {}) => {
  await assertModel(modelId, includeInactive);

  const query = { modelId };
  if (!includeInactive) query.isActive = true;

  return WatchSize.find(query)
    .populate({ path: "lugWidthId", select: "value unit label" })
    .sort({ label: 1 })
    .lean();
};

const createSizeForModel = async (modelId, { label, dimensions, lugWidthId }) => {
  await assertModel(modelId, false);
  await assertActiveLugWidth(lugWidthId);

  // Matches the unique index, which also covers inactive sizes.
  if (await WatchSize.exists({ modelId, label })) {
    throw new AppError("Watch size with this label already exists for this model", 409);
  }

  return WatchSize.create({
    modelId,
    label,
    dimensions: dimensions || null,
    lugWidthId: lugWidthId || null,
  });
};

// GET /api/watch-sizes/:id, PUT /:id, PATCH /:id/status
const crud = createWatchCrud({
  Model: WatchSize,
  label: "Watch size",
  parent: { field: "modelId", Model: WatchModel, label: "Watch model" },
  uniqueKey: ["modelId", "label"],
  beforeUpdate: (size, data) => assertActiveLugWidth(data.lugWidthId),
  updateRules: updateWatchSizeRules,
});

module.exports = {
  crud,
  getSizesByModel,
  createSizeForModel,
};
