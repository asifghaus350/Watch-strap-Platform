const {
  idParam,
  requiredString,
  optionalString,
  optionalObjectId,
} = require("../../utils/validators");

const modelIdRules = [idParam()];

// POST /api/watch-models/:id/sizes — the model comes from the route.
const createWatchSizeRules = [
  idParam(),
  requiredString("label", false, "Watch size label"),
  optionalString("dimensions", "Dimensions"),
  optionalObjectId("lugWidthId", "lugWidthId"),
];

// PUT /api/watch-sizes/:id — modelId moves the size; lugWidthId: null clears it.
const updateWatchSizeRules = [
  optionalObjectId("modelId", "modelId"),
  requiredString("label", true, "Watch size label"),
  optionalString("dimensions", "Dimensions"),
  optionalObjectId("lugWidthId", "lugWidthId"),
];

module.exports = { modelIdRules, createWatchSizeRules, updateWatchSizeRules };
