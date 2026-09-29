const { body, query } = require("express-validator");

const {
  SLUG_PATTERN,
  idParam,
  objectIdField,
  optionalObjectId,
  booleanField,
} = require("../../utils/validators");

const HIERARCHY_FIELDS = ["watchSeriesId", "watchModelId", "watchSizeId"];

/** @param {boolean} partial true for update */
const mappingBodyRules = (partial) => [
  objectIdField("variantId", partial, "variantId"),
  objectIdField("watchBrandId", partial, "watchBrandId"),
  // null clears an optional level, e.g. to widen a mapping to the whole series.
  ...HIERARCHY_FIELDS.map((name) => optionalObjectId(name, name)),
  booleanField("isActive"),
];

const createMappingRules = mappingBodyRules(false);

const updateMappingRules = [idParam(), ...mappingBodyRules(true)];

const mappingIdRules = [idParam()];

const listMappingRules = [
  ...["variantId", "watchBrandId", ...HIERARCHY_FIELDS].map((name) =>
    query(name).optional().isMongoId().withMessage(`Invalid ${name}`)
  ),
  query("isActive").optional().isIn(["true", "false"]).withMessage("isActive must be true or false"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer").toInt(),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("limit must be between 1 and 100")
    .toInt(),
];

const MAX_BULK_MAPPINGS = 200;

const bulkMappingRules = [
  body("mappings")
    .isArray({ min: 1, max: MAX_BULK_MAPPINGS })
    .withMessage(`mappings must be an array of 1 to ${MAX_BULK_MAPPINGS} items`),
  body("mappings.*.variantId").isMongoId().withMessage("Each mapping needs a valid variantId"),
  body("mappings.*.watchBrandId").isMongoId().withMessage("Each mapping needs a valid watchBrandId"),
  ...HIERARCHY_FIELDS.map((name) =>
    body(`mappings.*.${name}`)
      .optional({ values: "null" })
      .isMongoId()
      .withMessage(`${name} must be a valid id`)
  ),
];

/** Slug-style values: lowercase letters, numbers and hyphens. */
const slugQuery = (name) =>
  query(name).optional().matches(SLUG_PATTERN).withMessage(`Invalid ${name}`);

const requiresParent = (name, parent) =>
  query(name).custom((value, { req }) => {
    if (value !== undefined && !req.query[parent]) {
      throw new Error(`${name} requires ${parent}`);
    }
    return true;
  });

const priceQuery = (name) =>
  query(name)
    .optional()
    .isFloat({ min: 0 })
    .withMessage(`${name} must be a non-negative amount in rupees`);

// GET /api/compatibility/search
const searchRules = [
  slugQuery("brand"),
  slugQuery("series"),
  slugQuery("model"),
  query("size")
    .optional()
    .isString()
    .isLength({ min: 1, max: 30 })
    .withMessage("Invalid size"),
  requiresParent("series", "brand"),
  requiresParent("model", "series"),
  requiresParent("size", "model"),
  query("lugWidth")
    .optional()
    .matches(/^\d+(\.\d+)?\s?(mm)?$/i)
    .withMessage("lugWidth must look like 20 or 20mm"),
  slugQuery("material"),
  slugQuery("color"),
  slugQuery("strapType"),
  priceQuery("minPrice"),
  priceQuery("maxPrice"),
  query("maxPrice").custom((max, { req }) => {
    const { minPrice } = req.query;
    if (max !== undefined && minPrice !== undefined && Number(max) < Number(minPrice)) {
      throw new Error("maxPrice cannot be lower than minPrice");
    }
    return true;
  }),
  query("inStock").optional().isIn(["true", "false"]).withMessage("inStock must be true or false"),
  query("sort")
    .optional()
    .isIn(["newest", "price_asc", "price_desc"])
    .withMessage("sort must be one of: newest, price_asc, price_desc"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("limit must be between 1 and 50"),
];

module.exports = {
  createMappingRules,
  updateMappingRules,
  mappingIdRules,
  listMappingRules,
  bulkMappingRules,
  searchRules,
};
