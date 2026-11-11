const { body } = require("express-validator");

const nameRule = (optional) => {
  const chain = body("name");

  return (optional ? chain.optional() : chain.exists().withMessage("Name is required").bail())
    .isString()
    .withMessage("Name must be a string")
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters");
};

const emailRule = () =>
  body("email")
    .exists()
    .withMessage("Email is required")
    .bail()
    .isString()
    .withMessage("Email must be a string")
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("Please provide a valid email address");

const passwordRule = (name, label) =>
  body(name)
    .exists()
    .withMessage(`${label} is required`)
    .bail()
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .isLength({ min: 8 })
    .withMessage(`${label} must be at least 8 characters long`);

const registerRules = [
  nameRule(false),
  emailRule(),
  passwordRule("password", "Password"),
];

const loginRules = [
  emailRule(),
  body("password")
    .exists()
    .withMessage("Password is required")
    .bail()
    .isString()
    .withMessage("Password must be a string")
    .notEmpty()
    .withMessage("Password is required"),
];

const updateProfileRules = [
  nameRule(true),
  body("whatsappUpdates").optional().isBoolean({ strict: true }).withMessage("whatsappUpdates must be true or false"),
  body("cartReminders").optional().isBoolean({ strict: true }).withMessage("cartReminders must be true or false"),
  body("avatar")
    .optional({ values: "null" })
    .isString()
    .withMessage("Avatar must be a string")
    .trim()
    .isLength({ max: 500 })
    .withMessage("Avatar URL is too long"),
  body("email")
    .optional()
    .isString()
    .withMessage("Email must be a string")
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("Please provide a valid email address"),
  // A mobile number for orders; "" removes it (only when the account also has an email).
  body("phone")
    .optional()
    .isString()
    .withMessage("Mobile number must be text")
    .bail()
    .customSanitizer((value) => value.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .custom((value) => value === "" || /^[6-9]\d{9}$/.test(value))
    .withMessage("Enter a valid 10-digit mobile number"),
  // Needed to change the email of an account that has a password.
  body("currentPassword").optional().isString().withMessage("Current password must be a string"),
];

const changePasswordRules = [
  // Not needed when the account has no password yet (made by mobile number).
  body("currentPassword")
    .optional()
    .isString()
    .withMessage("Current password must be a string"),
  passwordRule("newPassword", "New password").custom((value, { req }) => {
    if (value === req.body.currentPassword) {
      throw new Error("New password must be different from current password");
    }
    return true;
  }),
];

/** "+91 98450-12345" or "09845012345" -> "9845012345", then checked. */
const phoneRule = () =>
  body("phone")
    .exists({ values: "falsy" })
    .withMessage("Enter your mobile number")
    .bail()
    .isString()
    .withMessage("Mobile number must be text")
    .bail()
    .customSanitizer((value) => value.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .matches(/^[6-9]\d{9}$/)
    .withMessage("Enter a valid 10-digit mobile number");

const requestOtpRules = [phoneRule()];

const verifyOtpRules = [
  phoneRule(),
  body("code")
    .exists({ values: "falsy" })
    .withMessage("Enter the code we sent")
    .bail()
    .isString()
    .bail()
    .trim()
    .matches(/^\d{6}$/)
    .withMessage("The code has 6 digits"),
  // Only for a new account; ignored when the number already has one.
  body("name")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
];

const linkTokenRule = () =>
  body("token")
    .isString()
    .withMessage("This link is not valid")
    .bail()
    .matches(/^[a-f0-9]{64}$/)
    .withMessage("This link is not valid");

const forgotPasswordRules = [emailRule()];
const googleRules = [
  body("credential")
    .isString()
    .withMessage("Google sign-in failed. Please try again.")
    .bail()
    .isLength({ min: 20, max: 4096 })
    .withMessage("Google sign-in failed. Please try again."),
];
const resetPasswordRules = [linkTokenRule(), passwordRule("password", "Password")];
const verifyEmailRules = [linkTokenRule()];

module.exports = {
  googleRules,
  forgotPasswordRules,
  resetPasswordRules,
  verifyEmailRules,
  requestOtpRules,
  verifyOtpRules,
  nameRule,
  emailRule,
  passwordRule,
  registerRules,
  loginRules,
  updateProfileRules,
  changePasswordRules,
};
