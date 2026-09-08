const { body } = require("express-validator");

const colorValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Color name is required."),

  body("slug")
    .trim()
    .notEmpty()
    .withMessage("Color slug is required.")
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage(
      "Color slug must contain only lowercase letters, numbers, and hyphens."
    ),

  body("description")
    .optional()
    .trim()
    .isString()
    .withMessage("Color description must be a string."),

  body("hexCode")
    .optional()
    .trim()
    .matches(/^#(?:[0-9a-fA-F]{3}){1,2}$/)
    .withMessage(
      "hexCode must be a valid hexadecimal color code."
    ),

  body("image")
    .optional()
    .trim()
    .isString()
    .withMessage("Color image must be a string."),

  body("isActive")
    .optional()
    .isBoolean()
    .withMessage("isActive must be a boolean.")
    .toBoolean(),

  body("sortOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Sort order must be a non-negative integer.")
    .toInt(),
];

module.exports = colorValidator;