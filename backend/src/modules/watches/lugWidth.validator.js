const { body } = require("express-validator");

const { LUG_WIDTH_UNITS } = require("../../constants/enums");
const { requiredString } = require("../../utils/validators");

const createLugWidthRules = [
  body("value")
    .exists({ values: "null" })
    .withMessage("Lug width value is required")
    .bail()
    .isFloat({ gt: 0 })
    .withMessage("Lug width value must be a number greater than 0")
    .toFloat(),
  body("unit")
    .default("mm")
    .isString()
    .withMessage("Lug width unit must be a string")
    .bail()
    .trim()
    .toLowerCase()
    .isIn(LUG_WIDTH_UNITS)
    .withMessage(`Lug width unit must be one of: ${LUG_WIDTH_UNITS.join(", ")}`),
  requiredString("label", false, "Lug width label"),
];

module.exports = { createLugWidthRules };
