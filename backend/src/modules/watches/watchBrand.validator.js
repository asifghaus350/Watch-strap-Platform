const { body } = require("express-validator");

const { WATCH_BRAND_TYPES, COMPATIBILITY_MODES } = require("../../constants/enums");
const { requiredString, slugField, optionalString } = require("../../utils/validators");

const typeRule = (partial) => {
  const chain = body("type");

  return (partial ? chain.optional() : chain.exists().withMessage("Watch brand type is required").bail())
    .isIn(WATCH_BRAND_TYPES)
    .withMessage(`Watch brand type must be one of: ${WATCH_BRAND_TYPES.join(", ")}`);
};

/** @param {boolean} partial true for update */
const watchBrandRules = (partial) => [
  requiredString("name", partial, "Watch brand name"),
  slugField(partial, "Watch brand slug"),
  optionalString("logo", "Logo"),
  typeRule(partial),
  // Optional on create: defaults from type (smart → explicit, traditional → lugWidth).
  body("compatibilityMode")
    .optional()
    .isIn(COMPATIBILITY_MODES)
    .withMessage(`compatibilityMode must be one of: ${COMPATIBILITY_MODES.join(", ")}`),
];

module.exports = {
  createWatchBrandRules: watchBrandRules(false),
  updateWatchBrandRules: watchBrandRules(true),
};
