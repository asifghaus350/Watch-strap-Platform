const { query } = require("express-validator");

const {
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
  objectIdField("lugWidthId", partial, "lugWidthId"),
  booleanField("isActive"),
];

const createMappingRules = mappingBodyRules(false);

const updateMappingRules = [idParam(), ...mappingBodyRules(true)];

const mappingIdRules = [idParam()];

const listMappingRules = [
  ...["variantId", "watchBrandId", "lugWidthId", ...HIERARCHY_FIELDS].map((name) =>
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

module.exports = {
  createMappingRules,
  updateMappingRules,
  mappingIdRules,
  listMappingRules,
};
