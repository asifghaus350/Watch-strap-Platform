const { body } = require("express-validator");

const materialValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Material name is required."),

  body("slug")
    .trim()
    .notEmpty()
    .withMessage("Material slug is required.")
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage(
      "Material slug must contain only lowercase letters, numbers, and hyphens."
    ),

  body("description")
    .optional()
    .trim()
    .isString()
    .withMessage("Material description must be a string."),

  body("image")
    .optional()
    .trim()
    .isString()
    .withMessage("Material image must be a string."),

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

module.exports = materialValidator;