const express = require("express");

const userController = require("./user.controller");
const { userIdRules, listUserRules, createUserRules, updateUserRules, userStatusRules } = require("./user.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// All user management is admin-only.
router.use(adminOnly);

// GET /api/users?search=&role=&isActive=&page=&limit= — with order count and spend
router.get("/", validate(listUserRules), userController.listUsers);

// POST /api/users — { name, email, password, role }
router.post("/", validate(createUserRules), userController.createUser);

// GET /api/users/:id
router.get("/:id", validate(userIdRules), userController.getUserById);

// PUT /api/users/:id — { name?, role? }
router.put("/:id", validate(updateUserRules), userController.updateUser);

// PATCH /api/users/:id/status — { isActive }
router.patch("/:id/status", validate(userStatusRules), userController.updateUserStatus);

module.exports = router;
