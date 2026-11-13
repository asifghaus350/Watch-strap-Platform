const { body, query } = require("express-validator");

const { DISCOUNT_TYPES } = require("../../constants/enums");
const { field, idParam, optionalString, booleanField, statusRules } = require("../../utils/validators");

const CODE_PATTERN = /^[A-Z0-9_-]{3,30}$/;

const codeRule = (chain) =>
  chain
    .isString()
    .withMessage("Coupon code must be a string")
    .bail()
    .trim()
    .toUpperCase()
    .matches(CODE_PATTERN)
    .withMessage("Coupon code must be 3–30 letters, numbers, hyphens or underscores");

const paiseRule = (name, label) =>
  body(name)
    .optional({ values: "null" })
    .isInt({ min: 0 })
    .withMessage(`${label} must be a non-negative whole number of paise`)
    .toInt();

const limitRule = (name, label) =>
  body(name)
    .optional({ values: "null" })
    .isInt({ min: 1 })
    .withMessage(`${label} must be a whole number of at least 1`)
    .toInt();

const dateRule = (name) =>
  body(name)
    .optional({ values: "null" })
    .isISO8601()
    .withMessage(`${name} must be a date`)
    .toDate();

/** @param {boolean} partial true for update */
const couponRules = (partial) => [
  codeRule(field("code", partial, "Coupon code is required")),
  optionalString("description", "description")
    .isLength({ max: 200 })
    .withMessage("description cannot exceed 200 characters"),

  field("discountType", partial, "discountType is required")
    .isIn(DISCOUNT_TYPES)
    .withMessage(`discountType must be one of: ${DISCOUNT_TYPES.join(", ")}`),

  field("discountValue", partial, "discountValue is required")
    .isInt({ min: 1 })
    .withMessage("discountValue must be a whole number of at least 1")
    .bail()
    .toInt()
    .custom((value, { req }) => {
      if (req.body.discountType === "percentage" && value > 100) {
        throw new Error("A percentage discount cannot exceed 100");
      }
      return true;
    }),

  body("appliesTo").optional().isIn(["straps", "watches", "both"]).withMessage("appliesTo must be straps, watches or both"),
  paiseRule("minimumOrderValue", "minimumOrderValue"),
  paiseRule("maximumDiscount", "maximumDiscount"),
  limitRule("usageLimit", "usageLimit"),
  limitRule("perUserLimit", "perUserLimit"),

  dateRule("startAt"),
  dateRule("endAt").custom((endAt, { req }) => {
    const { startAt } = req.body;
    if (endAt && startAt && new Date(endAt) <= new Date(startAt)) {
      throw new Error("endAt must be after startAt");
    }
    return true;
  }),

  booleanField("isActive"),
  booleanField("showOnSite"),
];

const listCouponRules = [
  query("search").optional().isString().isLength({ max: 30 }),
  query("isActive").optional().isIn(["true", "false"]).withMessage("isActive must be true or false"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

// POST /api/coupons/validate — the customer's typed code; any spelling is
// accepted and a bad code gets a friendly 400 from the service.
const validateCouponRules = [
  body("code")
    .exists({ values: "falsy" })
    .withMessage("Enter a coupon code")
    .bail()
    .isString()
    .withMessage("Coupon code must be a string")
    .trim()
    .isLength({ max: 30 })
    .withMessage("This coupon code is not valid"),
];

module.exports = {
  createCouponRules: couponRules(false),
  updateCouponRules: [idParam(), ...couponRules(true)],
  couponIdRules: [idParam()],
  couponStatusRules: statusRules,
  listCouponRules,
  validateCouponRules,
};
