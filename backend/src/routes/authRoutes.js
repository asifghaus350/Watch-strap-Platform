const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const authController = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");

const {
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateChangePassword,
} = require("../validators/authValidator");

const router = express.Router();

/**
 * @route   POST /api/auth/register
 * @desc    Register a new customer account
 * @access  Public
 */
router.post(
  "/register",
  validateRegister,
  authController.register
);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user and issue JWT
 * @access  Public
 */
router.post(
  "/login",
  validateLogin,
  authController.login
);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout current authenticated user
 * @access  Private
 */
router.post(
  "/logout",
  authMiddleware,
  authController.logout
);

/**
 * @route   GET /api/auth/profile
 * @desc    Get authenticated user's profile
 * @access  Private
 */
router.get(
  "/profile",
  authMiddleware,
  authController.getProfile
);

/**
 * @route   PUT /api/auth/profile
 * @desc    Update authenticated user's profile
 * @access  Private
 */
router.put(
  "/profile",
  authMiddleware,
  validateProfileUpdate,
  authController.updateProfile
);

/**
 * @route   PUT /api/auth/change-password
 * @desc    Change authenticated user's password
 * @access  Private
 */
router.put(
  "/change-password",
  authMiddleware,
  validateChangePassword,
  authController.changePassword
);


router.post("/", authValidator, validateRequest, authController.createAuth);

router.put(
  "/:id",
  authValidator,
  validateRequest,
  authController.updateAuth
);

module.exports = router;