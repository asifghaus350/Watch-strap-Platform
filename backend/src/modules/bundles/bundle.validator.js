const { body, param, query } = require("express-validator");

const { field, idParam, slugField, booleanField, statusRules, SLUG_PATTERN } = require("../../utils/validators");

const STATES = ["live", "scheduled", "ended", "off"];

const dateRule = (name) =>
  body(name).optional({ values: "null" }).isISO8601().withMessage(`${name} must be a date`).toDate();

/** @param {boolean} partial true for update */
const bundleRules = (partial) => [
  field("name", partial, "Name is required")
    .isString()
    .withMessage("Name must be text")
    .bail()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage("Name must be 1–80 characters"),
  slugField(partial, "Address"),
  body("description").optional().isString().bail().trim().isLength({ max: 500 }).withMessage("Description can be up to 500 characters"),
  body("image")
    .optional()
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^(https?:\/\/|\/uploads\/)\S+$/.test(value))
    .withMessage("Image must be an image address"),
  field("productIds", partial, "Pick the straps in the set")
    .isArray({ min: 2, max: 4 })
    .withMessage("A set needs 2 to 4 straps"),
  body("productIds.*").isMongoId().withMessage("productIds must contain valid ids"),
  // Paise. ₹1 to ₹10,00,000.
  field("price", partial, "Set price is required")
    .isInt({ min: 100, max: 100000000 })
    .withMessage("Set price must be a whole number of paise from 100 to 100000000")
    .toInt(),
  booleanField("isActive"),
  dateRule("startAt"),
  dateRule("endAt"),
  body("sortOrder").optional().isInt({ min: 0, max: 1000 }).withMessage("sortOrder must be a whole number from 0 to 1000").toInt(),
];

const listRules = [
  query("productId").optional().isMongoId().withMessage("Invalid productId"),
];

const adminListRules = [
  query("search").optional().isString().isLength({ max: 80 }).withMessage("search can be up to 80 characters"),
  query("state").optional().isIn(STATES).withMessage(`state must be one of: ${STATES.join(", ")}`),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

module.exports = {
  listRules,
  adminListRules,
  slugRules: [param("slug").isString().trim().toLowerCase().matches(SLUG_PATTERN).withMessage("Invalid address")],
  createBundleRules: bundleRules(false),
  updateBundleRules: [idParam(), ...bundleRules(true)],
  idRules: [idParam()],
  statusRules,
};
