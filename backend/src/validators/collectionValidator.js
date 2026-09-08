const { body } = require("express-validator");

const collectionValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Collection name is required."),

  body("slug")
    .trim()
    .notEmpty()
    .withMessage("Collection slug is required.")
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage(
      "Collection slug must contain only lowercase letters, numbers, and hyphens."
    ),

  body("description")
    .optional()
    .trim()
    .isString()
    .withMessage("Collection description must be a string."),

  body("image")
    .optional()
    .trim()
    .isString()
    .withMessage("Collection image must be a string."),

  body("featured")
    .optional()
    .isBoolean()
    .withMessage("featured must be a boolean.")
    .toBoolean(),

  body("sortOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Sort order must be a non-negative integer.")
    .toInt(),

  body("isActive")
    .optional()
    .isBoolean()
    .withMessage("isActive must be a boolean.")
    .toBoolean(),
];

module.exports = collectionValidator;