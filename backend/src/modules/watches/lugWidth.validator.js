const { body } = require("express-validator");

const { LUG_WIDTH_UNITS } = require("../../constants/enums");
const { requiredString, optionalString } = require("../../utils/validators");

/** @param {boolean} partial true for update */
const lugWidthRules = (partial) => {
  const value = body("value");

  return [
    (partial
      ? value.optional()
      : value.exists({ values: "null" }).withMessage("Lug width value is required").bail())
      .isFloat({ gt: 0 })
      .withMessage("Lug width value must be a number greater than 0")
      .toFloat(),
    // Defaults to "mm" in the service when omitted on create.
    body("unit")
      .optional()
      .isString()
      .withMessage("Lug width unit must be a string")
      .bail()
      .trim()
      .toLowerCase()
      .isIn(LUG_WIDTH_UNITS)
      .withMessage(`Lug width unit must be one of: ${LUG_WIDTH_UNITS.join(", ")}`),
    requiredString("label", partial, "Lug width label"),
    optionalString("image", "Image"),
  ];
};

module.exports = {
  createLugWidthRules: lugWidthRules(false),
  updateLugWidthRules: lugWidthRules(true),
};
