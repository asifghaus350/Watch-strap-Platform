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
  body("avatar")
    .optional({ values: "null" })
    .isString()
    .withMessage("Avatar must be a string")
    .trim(),
];

const changePasswordRules = [
  body("currentPassword")
    .exists()
    .withMessage("Current password is required")
    .bail()
    .isString()
    .withMessage("Current password must be a string"),
  passwordRule("newPassword", "New password").custom((value, { req }) => {
    if (value === req.body.currentPassword) {
      throw new Error("New password must be different from current password");
    }
    return true;
  }),
];

module.exports = {
  nameRule,
  emailRule,
  passwordRule,
  registerRules,
  loginRules,
  updateProfileRules,
  changePasswordRules,
};
