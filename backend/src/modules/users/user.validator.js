const { body, query } = require("express-validator");

const { USER_ROLES } = require("../../constants/enums");
const { idParam, statusRules } = require("../../utils/validators");
const { nameRule, emailRule, passwordRule } = require("../auth/auth.validator");

const roleRule = (required) =>
  (required ? body("role").exists().withMessage("Role is required").bail() : body("role").optional())
    .isIn(USER_ROLES)
    .withMessage(`Role must be one of: ${USER_ROLES.join(", ")}`);

const userIdRules = [idParam()];

// GET /api/users?search=&role=&isActive=&page=&limit=
const listUserRules = [
  query("search").optional().isString().isLength({ max: 100 }),
  query("role").optional().isIn([...USER_ROLES, "guest", "staff"]).withMessage("Unknown role"),
  query("isActive").optional().isIn(["true", "false"]).withMessage("isActive must be true or false"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

// POST /api/users — an admin creates a customer or another admin.
const createUserRules = [nameRule(false), emailRule(), passwordRule("password", "Password"), roleRule(true)];

// PUT /api/users/:id — only name and role; email and password stay with the user.
const updateUserRules = [idParam(), nameRule(true), roleRule(false)];

module.exports = {
  userIdRules,
  listUserRules,
  createUserRules,
  updateUserRules,
  userStatusRules: statusRules,
};
