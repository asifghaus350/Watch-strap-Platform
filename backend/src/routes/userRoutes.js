const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const userController = require("../controllers/userController");
const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const {
  validateUserId,
  validateUserStatus,
} = require("../validators/userValidator");

const router = express.Router();

/**
 * @route   GET /api/users/:userId
 * @desc    Get a user by ID
 * @access  Admin
 */
router.get(
  "/:userId",
  authMiddleware,
  authorizeRoles("admin"),
  validateUserId,
  userController.getUserById
);

/**
 * @route   PUT /api/users/:userId/status
 * @desc    Activate or deactivate a user account
 * @access  Admin
 */
router.put(
  "/:userId/status",
  authMiddleware,
  authorizeRoles("admin"),
  validateUserId,
  validateUserStatus,
  userController.updateUserStatus
);

router.post("/", userValidator, validateRequest, userController.createUser);

router.put(
  "/:id",
  userValidator,
  validateRequest,
  userController.updateUser
);
module.exports = router;