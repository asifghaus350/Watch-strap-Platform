const { body } = require("express-validator");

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
