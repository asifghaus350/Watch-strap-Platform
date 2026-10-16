const express = require("express");

const userController = require("./user.controller");
const { userIdRules, listUserRules, createUserRules, updateUserRules, userStatusRules } = require("./user.validator");
const validate = require("../../middleware/validate");
const { allow, authenticate, authorize } = require("../../middleware/auth");

const router = express.Router();

// All user management is admin-only.
// Support staff may look customers up (D45); only an admin creates staff or changes roles.
router.use(authenticate);

// GET /api/users?search=&role=&isActive=&page=&limit= — with order count and spend
router.get("/", allow("customers"), validate(listUserRules), userController.listUsers);

// POST /api/users — { name, email, password, role }
router.post("/", authorize("admin"), validate(createUserRules), userController.createUser);

// GET /api/users/:id
router.get("/:id", allow("customers"), validate(userIdRules), userController.getUserById);

// PUT /api/users/:id — { name?, role? }
router.put("/:id", authorize("admin"), validate(updateUserRules), userController.updateUser);

// PATCH /api/users/:id/status — { isActive }
router.patch("/:id/status", authorize("admin"), validate(userStatusRules), userController.updateUserStatus);

module.exports = router;
