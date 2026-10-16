const { body } = require("express-validator");

const { idParam, requiredString, optionalString, booleanField, field } = require("../../utils/validators");

/** "+91 98765-43210", "09876543210" → "9876543210" */
const normalizePhone = (value) =>
  String(value)
    .replace(/[\s()-]/g, "")
    .replace(/^(\+91|91|0)(?=\d{10}$)/, "");

/** @param {boolean} partial true for update */
const addressRules = (partial) => [
  requiredString("fullName", partial, "Full name")
    .isLength({ max: 100 })
    .withMessage("Full name cannot exceed 100 characters"),

  field("phone", partial, "Phone number is required")
    .customSanitizer(normalizePhone)
    .matches(/^[6-9]\d{9}$/)
    .withMessage("Enter a valid 10-digit Indian mobile number"),

  requiredString("addressLine1", partial, "Address")
    .isLength({ max: 200 })
    .withMessage("Address cannot exceed 200 characters"),
  optionalString("addressLine2", "Address line 2")
    .isLength({ max: 200 })
    .withMessage("Address line 2 cannot exceed 200 characters"),

  requiredString("city", partial, "City").isLength({ max: 100 }).withMessage("City is too long"),
  requiredString("state", partial, "State").isLength({ max: 100 }).withMessage("State is too long"),

  field("postalCode", partial, "PIN code is required")
    .customSanitizer((value) => String(value).replace(/\s/g, ""))
    .matches(/^[1-9]\d{5}$/)
    .withMessage("Enter a valid 6-digit PIN code"),

  body("country")
    .optional()
    .equals("India")
    .withMessage("We currently deliver only within India"),

  booleanField("isDefault"),
];

module.exports = {
  addressRules,
  normalizePhone,
  createAddressRules: addressRules(false),
  updateAddressRules: [idParam(), ...addressRules(true)],
  addressIdRules: [idParam()],
};
