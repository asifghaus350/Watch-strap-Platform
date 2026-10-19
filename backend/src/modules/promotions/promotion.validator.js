const { body, query } = require("express-validator");

const { PROMOTION_TYPES } = require("../../constants/enums");
const { field, idParam, booleanField, statusRules } = require("../../utils/validators");

const STATES = ["live", "scheduled", "ended", "off"];

const text = (name, label, partial, max) =>
  field(name, partial, `${label} is required`)
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .trim()
    .isLength({ min: 1, max })
    .withMessage(`${label} must be 1–${max} characters`);

/** A whole number that can be cleared with null. */
const wholeNumber = (name, label, min, max) =>
  body(name)
    .optional({ values: "null" })
    .isInt({ min, max })
    .withMessage(`${label} must be a whole number from ${min} to ${max}`)
    .toInt();

const dateRule = (name) =>
  body(name).optional({ values: "null" }).isISO8601().withMessage(`${name} must be a date`).toDate();

const idList = (name) => [
  body(name).optional().isArray({ max: 100 }).withMessage(`${name} must be a list of up to 100 ids`),
  body(`${name}.*`).isMongoId().withMessage(`${name} must contain valid ids`),
];

/** @param {boolean} partial true for update */
const promotionRules = (partial) => [
  text("name", "Name", partial, 80),
  text("title", "Customer-facing title", partial, 80),
  body("description").optional().isString().bail().trim().isLength({ max: 300 }).withMessage("description can be up to 300 characters"),
  field("type", partial, "type is required")
    .isIn(PROMOTION_TYPES)
    .withMessage(`type must be one of: ${PROMOTION_TYPES.join(", ")}`),
  booleanField("isActive"),
  dateRule("startAt"),
  dateRule("endAt"),
  wholeNumber("priority", "priority", 0, 100),
  // Paise. Up to ₹10,00,000.
  wholeNumber("minSubtotal", "minSubtotal", 0, 100000000),

  body("appliesTo").optional().isIn(["straps", "watches", "both"]).withMessage("appliesTo must be straps, watches or both"),
  body("scope").optional().isObject().withMessage("scope must be an object"),
  ...idList("scope.categoryIds"),
  ...idList("scope.collectionIds"),
  ...idList("scope.productIds"),

  wholeNumber("percentOff", "percentOff", 1, 100),
  wholeNumber("buyQuantity", "buyQuantity", 1, 10),
  wholeNumber("getQuantity", "getQuantity", 1, 10),
  wholeNumber("bundleSize", "bundleSize", 2, 10),
  wholeNumber("bundlePrice", "bundlePrice", 100, 100000000),
  wholeNumber("maxDiscount", "maxDiscount", 100, 100000000),
  body("giftVariantId").optional({ values: "null" }).isMongoId().withMessage("giftVariantId must be a valid id"),
  wholeNumber("usageLimit", "usageLimit", 1, 1000000),
  wholeNumber("perCustomerLimit", "perCustomerLimit", 1, 100),
];

const listPromotionRules = [
  query("search").optional().isString().isLength({ max: 80 }).withMessage("search can be up to 80 characters"),
  query("type").optional().isIn(PROMOTION_TYPES).withMessage(`type must be one of: ${PROMOTION_TYPES.join(", ")}`),
  query("state").optional().isIn(STATES).withMessage(`state must be one of: ${STATES.join(", ")}`),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

module.exports = {
  createPromotionRules: promotionRules(false),
  updatePromotionRules: [idParam(), ...promotionRules(true)],
  promotionIdRules: [idParam()],
  promotionStatusRules: statusRules,
  listPromotionRules,
};
