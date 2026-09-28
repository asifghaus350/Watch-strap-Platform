const { body } = require("express-validator");

const {
  field,
  objectIdField,
  optionalObjectId,
  optionalString,
  booleanField,
} = require("../../utils/validators");

const moneyRule = (name, required, label) => {
  const chain = body(name);

  return (required
    ? chain.exists({ values: "null" }).withMessage(`${label} is required`).bail()
    : chain.optional({ values: "null" }))
    .isFloat({ min: 0 })
    .withMessage(`${label} must be a non-negative number`)
    .toFloat();
};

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
  objectIdField("lugWidthId", partial, "lugWidthId"),

  optionalString("strapLength", "strapLength"),
  optionalString("wristSize", "wristSize"),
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

  booleanField("isActive"),
];

module.exports = { productVariantRules };
