const { body } = require("express-validator");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const productVariantValidator = [
  body("productId")
    .matches(objectIdRegex)
    .withMessage("productId must be a valid MongoDB ObjectId."),

  body("sku")
    .trim()
    .notEmpty()
    .withMessage("SKU is required.")
    .matches(/^[A-Za-z0-9-_]+$/)
    .withMessage(
      "SKU can contain only letters, numbers, hyphens, and underscores."
    )
    .toUpperCase(),

  body("price")
    .isFloat({ min: 0 })
    .withMessage("Price must be a non-negative number.")
    .toFloat(),

  body("compareAtPrice")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("compareAtPrice must be a non-negative number.")
    .toFloat(),

  body("materialId")
    .optional()
    .matches(objectIdRegex)
    .withMessage("materialId must be a valid MongoDB ObjectId."),

  body("colorId")
    .optional()
    .matches(objectIdRegex)
    .withMessage("colorId must be a valid MongoDB ObjectId."),

  body("lugWidthId")
    .matches(objectIdRegex)
    .withMessage("lugWidthId must be a valid MongoDB ObjectId."),

  body("strapLength")
    .optional()
    .trim()
    .isString()
    .withMessage("strapLength must be a string."),

  body("wristSize")
    .optional()
    .trim()
    .isString()
    .withMessage("wristSize must be a string."),

  body("closureType")
    .optional()
    .trim()
    .isString()
    .withMessage("closureType must be a string."),

  body("thickness")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("Thickness must be a non-negative number.")
    .toFloat(),

  body("images")
    .optional()
    .isArray()
    .withMessage("Variant images must be an array."),

  body("images.*")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Variant image cannot be empty.")
    .isString()
    .withMessage("Each variant image must be a string."),

  body("stock")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Stock must be a non-negative integer.")
    .toInt(),

  body("isActive")
    .optional()
    .isBoolean()
    .withMessage("isActive must be a boolean.")
    .toBoolean(),
];

module.exports = productVariantValidator;