const express = require("express");
const { body } = require("express-validator");

const authController = require("./auth.controller");
const {
  googleRules,
  forgotPasswordRules,
  resetPasswordRules,
  verifyEmailRules,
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

// POST /api/auth/forgot-password — { email }: emails a reset link (same answer for unknown emails)
router.post("/forgot-password", authLimiter, validate(forgotPasswordRules), authController.forgotPassword);

// POST /api/auth/reset-password — { token, password }: sets the password and signs in
router.post("/reset-password", authLimiter, validate(resetPasswordRules), authController.resetPassword);

// POST /api/auth/verify-email — { token } from the emailed link
router.post("/verify-email", authLimiter, validate(verifyEmailRules), authController.verifyEmail);

// POST /api/auth/verify-email/resend — a new link for the signed-in account
router.post("/verify-email/resend", authenticate, authController.resendVerification);

// POST /api/auth/logout — this token stops working on the server too
router.post("/logout", authenticate, authController.logout);

// POST /api/auth/logout-all — every session of the account ends (tokenVersion)
router.post("/logout-all", authenticate, authController.logoutEverywhere);

// GET /api/auth/google/config — { enabled, clientId } for the storefront's Google button
router.get("/google/config", authController.googleConfig);

// POST /api/auth/google — { credential }: Google's ID token; signs in, links or creates the account
router.post("/google", authLimiter, validate(googleRules), authController.googleSignIn);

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

/* ---------- Two-step sign-in (staff) ---------- */
const codeRule = body("code").isString().withMessage("Enter the code").bail().trim().isLength({ min: 6, max: 20 }).withMessage("Enter the 6-digit code or a recovery code");

// POST /api/auth/login/2fa — { challenge, code }: the second step of a staff sign-in
router.post(
  "/login/2fa",
  authLimiter,
  validate([body("challenge").isString().withMessage("Sign in again").bail().isLength({ max: 2000 }), codeRule]),
  authController.completeTwoFactor
);

// GET /api/auth/2fa — on or off, recovery codes left (staff)
router.get("/2fa", authenticate, authController.twoFactorStatus);

// POST /api/auth/2fa/setup — a new key for the authenticator app (not on until confirmed)
router.post("/2fa/setup", authenticate, authController.twoFactorSetup);

// POST /api/auth/2fa/enable — { code }: the first code turns it on; returns the recovery codes once
router.post("/2fa/enable", authenticate, authLimiter, validate([codeRule]), authController.twoFactorEnable);

// POST /api/auth/2fa/disable — { password?, code }
router.post(
  "/2fa/disable",
  authenticate,
  authLimiter,
  validate([body("password").optional().isString().isLength({ max: 200 }), codeRule]),
  authController.twoFactorDisable
);

// POST /api/auth/2fa/recovery-codes — { code }: a new set (the old ones stop working)
router.post("/2fa/recovery-codes", authenticate, authLimiter, validate([codeRule]), authController.twoFactorRecoveryCodes);

// DELETE /api/auth/account — { password? }: the customer closes their own account (customer item 7).
// A password account sends its password; one without a password must have signed in recently.
router.delete(
  "/account",
  authenticate,
  authLimiter,
  validate([body("password").optional({ values: "falsy" }).isString().isLength({ max: 200 })]),
  authController.deleteAccount
);

module.exports = router;
