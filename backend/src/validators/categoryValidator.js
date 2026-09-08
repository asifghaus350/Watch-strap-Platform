const { body } = require("express-validator");

const categoryValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Category name is required."),

  body("slug")
    .trim()
    .notEmpty()
    .withMessage("Category slug is required.")
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage(
      "Category slug must contain only lowercase letters, numbers, and hyphens."
    ),

  body("type")
    .trim()
    .notEmpty()
    .withMessage("Category type is required.")
    .isIn(["strapType", "material", "device", "collection", "sale"])
    .withMessage(
      "Category type must be one of: strapType, material, device, collection, sale."
    ),

  body("image")
    .optional()
    .trim()
    .isString()
    .withMessage("Category image must be a string."),

  body("description")
    .optional()
    .trim()
    .isString()
    .withMessage("Category description must be a string."),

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

module.exports = categoryValidator;