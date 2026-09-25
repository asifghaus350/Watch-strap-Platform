const express = require("express");

const userController = require("./user.controller");
const { userIdRules, userStatusRules } = require("./user.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// All user management is admin-only.
router.use(adminOnly);

// GET /api/users/:id
router.get("/:id", validate(userIdRules), userController.getUserById);

// PATCH /api/users/:id/status — { isActive }
router.patch("/:id/status", validate(userStatusRules), userController.updateUserStatus);

module.exports = router;
