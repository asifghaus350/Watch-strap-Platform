const express = require("express");

const authController = require("./auth.controller");
const {
  requestOtpRules,
  verifyOtpRules,
  registerRules,
  loginRules,
  updateProfileRules,
  changePasswordRules,
} = require("./auth.validator");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");
const { authLimiter } = require("../../middleware/rateLimit");

const router = express.Router();

// POST /api/auth/register — public, creates a customer account
router.post("/register", authLimiter, validate(registerRules), authController.register);

// POST /api/auth/login — public
router.post("/login", authLimiter, validate(loginRules), authController.login);

// POST /api/auth/otp/request — { phone }: sends a 6-digit sign-in code
router.post("/otp/request", authLimiter, validate(requestOtpRules), authController.requestOtp);

// POST /api/auth/otp/verify — { phone, code, name? }: signs in, or creates
// a customer account for a new number (name required then)
router.post("/otp/verify", authLimiter, validate(verifyOtpRules), authController.verifyOtp);

// POST /api/auth/logout — client discards its token
router.post("/logout", authenticate, authController.logout);

// GET /api/auth/profile
router.get("/profile", authenticate, authController.getProfile);

// PUT /api/auth/profile — partial update of name/avatar
router.put(
  "/profile",
  authenticate,
  validate(updateProfileRules),
  authController.updateProfile
);

// PUT /api/auth/change-password — logs out every other session
router.put(
  "/change-password",
  authenticate,
  validate(changePasswordRules),
  authController.changePassword
);

module.exports = router;
