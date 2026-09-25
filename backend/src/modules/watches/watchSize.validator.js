const { idParam, requiredString, optionalString, optionalObjectId } = require("../../utils/validators");

const modelIdRules = [idParam()];

// The model comes from the route (/watch-models/:id/sizes), not the body.
const createWatchSizeRules = [
  idParam(),
  requiredString("label", false, "Watch size label"),
  optionalString("dimensions", "Dimensions"),
  optionalObjectId("lugWidthId", "lugWidthId"),
];

module.exports = { modelIdRules, createWatchSizeRules };
