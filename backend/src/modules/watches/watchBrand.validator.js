const { requiredString, slugField, optionalString } = require("../../utils/validators");

const createWatchBrandRules = [
  requiredString("name", false, "Watch brand name"),
  slugField(false, "Watch brand slug"),
  optionalString("logo", "Logo"),
];

module.exports = { createWatchBrandRules };
