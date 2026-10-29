const { body, query } = require("express-validator");

const {
  SLUG_PATTERN,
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

  // Optional: a strap may keep its photos on its colours (variants) instead.
  body("images")
    .optional()
    .isArray()
    .withMessage("Product images must be a list"),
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

const SORT_OPTIONS = [
  "relevance",
  "newest",
  "oldest",
  "price_asc",
  "price_desc",
  "best_selling",
  "top_rated",
  "featured",
];

const slugQuery = (name) =>
  query(name).optional().matches(SLUG_PATTERN).withMessage(`Invalid ${name}`);

const flagQuery = (name) =>
  query(name).optional().isIn(["true", "false"]).withMessage(`${name} must be true or false`);

const priceQuery = (name) =>
  query(name).optional().isFloat({ min: 0 }).withMessage(`${name} must be a non-negative amount in rupees`);

// GET /api/products
const listProductRules = [
  // "Recently viewed": up to 24 product ids, comma-separated.
  query("ids")
    .optional()
    .isString()
    .bail()
    .custom((value) => {
      const ids = value.split(",").filter(Boolean);
      return ids.length >= 1 && ids.length <= 24 && ids.every((id) => /^[a-f0-9]{24}$/i.test(id));
    })
    .withMessage("ids must be 1 to 24 product ids separated by commas"),
  query("search")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage("search must be 1 to 100 characters"),
  slugQuery("category"),
  slugQuery("collection"),
  slugQuery("material"),
  slugQuery("color"),
  query("lugWidth")
    .optional()
    .matches(/^\d+(\.\d+)?\s?(mm)?$/i)
    .withMessage("lugWidth must look like 20 or 20mm"),
  priceQuery("minPrice"),
  priceQuery("maxPrice"),
  query("maxPrice").custom((max, { req }) => {
    const { minPrice } = req.query;
    if (max !== undefined && minPrice !== undefined && Number(max) < Number(minPrice)) {
      throw new Error("maxPrice cannot be lower than minPrice");
    }
    return true;
  }),
  query("minRating")
    .optional()
    .isFloat({ min: 0, max: 5 })
    .withMessage("minRating must be between 0 and 5"),
  ...["inStock", "onSale", "newArrival", "bestSeller", "featured", "includeInactive"].map(flagQuery),
  query("sort")
    .optional()
    .isIn(SORT_OPTIONS)
    .withMessage(`sort must be one of: ${SORT_OPTIONS.join(", ")}`),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("limit must be between 1 and 50"),
];

module.exports = { productRules, listProductRules };
