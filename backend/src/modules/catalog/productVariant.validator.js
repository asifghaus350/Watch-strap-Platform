const { body } = require("express-validator");
const { isValidObjectId } = require("mongoose");

const { STRAP_FITTINGS } = require("../../constants/enums");
const {
  field,
  objectIdField,
  optionalObjectId,
  optionalString,
  booleanField,
} = require("../../utils/validators");

/** Money is integer paise: ₹2,499.00 is sent as 249900. */
const moneyRule = (name, required, label) => {
  const chain = body(name);

  return (required
    ? chain.exists({ values: "null" }).withMessage(`${label} is required`).bail()
    : chain.optional({ values: "null" }))
    .isInt({ min: 0 })
    .withMessage(`${label} must be a non-negative whole number of paise`)
    .toInt();
};

const wristSizeRule = (name) =>
  body(name)
    .optional({ values: "null" })
    .isInt({ min: 100, max: 300 })
    .withMessage(`${name} must be a whole number of mm between 100 and 300`)
    .toInt();

/**
 * Standard straps need a lug width on create; proprietary straps may omit
 * it. On update it is optional here and the model enforces the rule
 * against the variant's final fitting.
 */
const lugWidthRule = (partial) =>
  // One custom check: .optional() would apply to the whole chain and skip
  // the "required" branch when the field is missing.
  body("lugWidthId").custom((value, { req }) => {
    if (value === undefined || value === null || value === "") {
      if (!partial && req.body.fitting !== "proprietary") {
        throw new Error("lugWidthId is required for standard straps");
      }
      return true;
    }

    if (!isValidObjectId(value)) {
      throw new Error("lugWidthId must be a valid id");
    }

    return true;
  });

/** @param {boolean} partial true for update */
const productVariantRules = (partial) => [
  objectIdField("productId", partial, "productId"),

  field("sku", partial, "SKU is required")
    .isString()
    .withMessage("SKU must be a string")
    .bail()
    .trim()
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage("SKU can contain only letters, numbers, hyphens and underscores")
    .toUpperCase(),

  moneyRule("price", !partial, "Price"),
  moneyRule("compareAtPrice", false, "compareAtPrice"),

  optionalObjectId("materialId", "materialId"),
  optionalObjectId("colorId", "colorId"),

  body("fitting")
    .optional()
    .isIn(STRAP_FITTINGS)
    .withMessage(`fitting must be one of: ${STRAP_FITTINGS.join(", ")}`),

  lugWidthRule(partial),

  optionalString("optionLabel", "optionLabel"),
  optionalString("strapLength", "strapLength"),
  wristSizeRule("wristSizeMin"),
  wristSizeRule("wristSizeMax").custom((max, { req }) => {
    const min = req.body.wristSizeMin;
    if (min !== undefined && min !== null && Number(max) < Number(min)) {
      throw new Error("wristSizeMax cannot be smaller than wristSizeMin");
    }
    return true;
  }),
  optionalString("closureType", "closureType"),

  body("thickness")
    .optional({ values: "null" })
    .isFloat({ min: 0 })
    .withMessage("Thickness must be a non-negative number")
    .toFloat(),

  body("images").optional().isArray().withMessage("Variant images must be an array"),
  body("images.*")
    .isString()
    .withMessage("Each variant image must be a string")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Variant image cannot be empty"),

  body("stock")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Stock must be a non-negative integer")
    .toInt(),

  body("lowStockThreshold")
    .optional()
    .isInt({ min: 0 })
    .withMessage("lowStockThreshold must be a non-negative integer")
    .toInt(),

  booleanField("isActive"),
];

module.exports = { productVariantRules };
