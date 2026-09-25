const { idParam, requiredString, slugField } = require("../../utils/validators");

const brandIdRules = [idParam()];

const createWatchSeriesRules = [
  idParam(),
  requiredString("name", false, "Watch series name"),
  slugField(false, "Watch series slug"),
];

module.exports = { brandIdRules, createWatchSeriesRules };
