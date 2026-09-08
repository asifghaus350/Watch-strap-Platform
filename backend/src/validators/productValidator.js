const { body } = require("express-validator");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const productValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Product name is required."),

  body("slug")
    .trim()
    .notEmpty()
    .withMessage("Product slug is required.")
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage(
      "Product slug must contain only lowercase letters, numbers, and hyphens."
    ),

  body("description")
    .trim()
    .notEmpty()
    .withMessage("Product description is required."),

  body("shortDescription")
    .optional()
    .trim()
    .isString()
    .withMessage("Short description must be a string."),

  body("categoryIds")
    .isArray({ min: 1 })
    .withMessage("At least one category is required."),

  body("categoryIds.*")
    .matches(objectIdRegex)
    .withMessage("Each categoryId must be a valid MongoDB ObjectId."),

  body("collectionIds")
    .optional()
    .isArray()
    .withMessage("collectionIds must be an array."),

  body("collectionIds.*")
    .optional()
    .matches(objectIdRegex)
    .withMessage("Each collectionId must be a valid MongoDB ObjectId."),

  body("materialId")
    .optional()
    .matches(objectIdRegex)
    .withMessage("materialId must be a valid MongoDB ObjectId."),

  body("brand")
    .optional()
    .trim()
    .isString()
    .withMessage("Brand must be a string."),

  body("strapType")
    .trim()
    .notEmpty()
    .withMessage("Strap type is required."),

  body("images")
    .isArray({ min: 1 })
    .withMessage("At least one product image is required."),

  body("images.*")
    .trim()
    .notEmpty()
    .withMessage("Product image cannot be empty.")
    .isString()
    .withMessage("Each product image must be a string."),

  body("careInstructions")
    .optional()
    .trim()
    .isString()
    .withMessage("Care instructions must be a string."),

  body("warranty")
    .optional()
    .trim()
    .isString()
    .withMessage("Warranty must be a string."),

  body("isFeatured")
    .optional()
    .isBoolean()
    .withMessage("isFeatured must be a boolean.")
    .toBoolean(),

  body("isNew")
    .optional()
    .isBoolean()
    .withMessage("isNew must be a boolean.")
    .toBoolean(),

  body("isBestSeller")
    .optional()
    .isBoolean()
    .withMessage("isBestSeller must be a boolean.")
    .toBoolean(),

  body("isSale")
    .optional()
    .isBoolean()
    .withMessage("isSale must be a boolean.")
    .toBoolean(),

  body("isActive")
    .optional()
    .isBoolean()
    .withMessage("isActive must be a boolean.")
    .toBoolean(),
];

module.exports = productValidator;