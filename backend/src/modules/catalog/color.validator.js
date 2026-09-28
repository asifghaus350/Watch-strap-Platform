const { body } = require("express-validator");

const {
  requiredString,
  optionalString,
  slugField,
  booleanField,
  sortOrderField,
} = require("../../utils/validators");

/** @param {boolean} partial true for update */
const colorRules = (partial) => [
  requiredString("name", partial, "Color name"),
  slugField(partial, "Color slug"),
  optionalString("description", "Color description"),
  body("hexCode")
    .optional({ values: "null" })
    .isString()
    .withMessage("hexCode must be a string")
    .bail()
    .trim()
    .matches(/^#(?:[0-9a-fA-F]{3}){1,2}$/)
    .withMessage("hexCode must be a valid hex color such as #1A2B3C"),
  optionalString("image", "Color image"),
  booleanField("isActive"),
  sortOrderField(),
];

module.exports = { colorRules };
