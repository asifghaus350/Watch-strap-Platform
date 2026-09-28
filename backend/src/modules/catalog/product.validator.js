const { body } = require("express-validator");

const {
  field,
  requiredString,
  optionalString,
  slugField,
  booleanField,
} = require("../../utils/validators");

/** @param {boolean} partial true for update */
const productRules = (partial) => [
  requiredString("name", partial, "Product name"),
  slugField(partial, "Product slug"),
  requiredString("description", partial, "Product description"),
  optionalString("shortDescription", "Short description"),

  // Must include one category of type "strapType" (checked in the service).
  field("categoryIds", partial, "At least one category is required")
    .isArray({ min: 1 })
    .withMessage("At least one category is required"),
  body("categoryIds.*")
    .isMongoId()
    .withMessage("Each categoryId must be a valid id"),

  body("collectionIds")
    .optional()
    .isArray()
    .withMessage("collectionIds must be an array"),
  body("collectionIds.*")
    .isMongoId()
    .withMessage("Each collectionId must be a valid id"),

  field("images", partial, "At least one product image is required")
    .isArray({ min: 1 })
    .withMessage("At least one product image is required"),
  body("images.*")
    .isString()
    .withMessage("Each product image must be a string")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Product image cannot be empty"),

  optionalString("careInstructions", "Care instructions"),
  optionalString("warranty", "Warranty"),
  booleanField("isFeatured"),
  booleanField("isNewArrival"),
  booleanField("bestSellerOverride"),
  booleanField("isActive"),
];

module.exports = { productRules };
