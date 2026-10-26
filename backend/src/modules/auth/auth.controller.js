const authService = require("./auth.service");
const otpService = require("./otp.service");
const emailLinks = require("./emailLinks.service");
const googleService = require("./google.service");
const twoFactor = require("./twoFactor.service");
const { sendSuccess } = require("../../utils/response");
const accountDeletion = require("./accountDeletion.service");

// Staff with two-step sign-in get a challenge instead of a session.
const TWO_STEP = "Enter the 6-digit code from your authenticator app";

const register = async (req, res) => {
  const data = await authService.registerCustomer(req.body);

  sendSuccess(res, {
    status: 201,
    message: "Account created successfully",
    data,
  });
};

const login = async (req, res) => {
  const data = await authService.loginUser(req.body);

  sendSuccess(res, { message: data.twoFactorRequired ? TWO_STEP : "Login successful", data });
};

/**
 * JWTs are stateless: the client discards its token. The endpoint exists so
 * the client has one place to call and so a server-side revocation strategy
 * can be added later without changing the API.
 */
const logout = async (req, res) => {
  await authService.logout(req.user.userId, req.auth);
  sendSuccess(res, { message: "Logout successful" });
};

const deleteAccount = async (req, res) => {
  const data = await accountDeletion.deleteAccount(req.user.userId, req.body, req.auth);
  sendSuccess(res, { message: "Your account is closed", data });
};

const logoutEverywhere = async (req, res) => {
  await authService.logoutEverywhere(req.user.userId);
  sendSuccess(res, { message: "Signed out on every device" });
};

const googleConfig = async (req, res) => {
  sendSuccess(res, { message: "Google sign-in", data: { enabled: googleService.isEnabled(), clientId: googleService.clientId() } });
};

const googleSignIn = async (req, res) => {
  const data = await googleService.signInWithGoogle(req.body);
  if (data.twoFactorRequired) return sendSuccess(res, { message: TWO_STEP, data });
  return sendSuccess(res, { status: data.created ? 201 : 200, message: data.created ? "Account created successfully" : "Login successful", data });
};

const getProfile = async (req, res) => {
  const user = await authService.getProfile(req.user.userId);

  sendSuccess(res, { message: "Profile retrieved successfully", data: { user } });
};

const updateProfile = async (req, res) => {
  const user = await authService.updateProfile(req.user.userId, req.body);

  sendSuccess(res, { message: "Profile updated successfully", data: { user } });
};

const changePassword = async (req, res) => {
  const data = await authService.changePassword(req.user.userId, req.body);

  sendSuccess(res, { message: "Password changed successfully", data });
};

const requestOtp = async (req, res) => {
  const data = await otpService.requestCode(req.body.phone);
  sendSuccess(res, { message: `We sent a 6-digit code to +91 ${data.phone}`, data });
};

const verifyOtp = async (req, res) => {
  const data = await otpService.verifyCode(req.body);
  if (data.needsName) return sendSuccess(res, { message: "Tell us your name to create your account", data });
  if (data.twoFactorRequired) return sendSuccess(res, { message: TWO_STEP, data });
  return sendSuccess(res, {
    status: data.created ? 201 : 200,
    message: data.created ? "Account created successfully" : "Login successful",
    data,
  });
};

const forgotPassword = async (req, res) => {
  const data = await emailLinks.forgotPassword(req.body);
  sendSuccess(res, { message: "If an account uses this email, we have sent it a link to reset the password.", data });
};

const resetPassword = async (req, res) => {
  const data = await emailLinks.resetPassword(req.body);
  sendSuccess(res, { message: data.twoFactorRequired ? `Password changed. ${TWO_STEP} to sign in.` : "Password changed. You are signed in.", data });
};

const resendVerification = async (req, res) => {
  const data = await emailLinks.resendVerification(req.user.userId);
  sendSuccess(res, { message: data.alreadyVerified ? "Your email is already verified" : "We have sent you a new link", data });
};

const verifyEmail = async (req, res) => {
  const data = await emailLinks.verifyEmail(req.body);
  sendSuccess(res, { message: "Email verified. Thank you!", data });
};

const completeTwoFactor = async (req, res) => {
  const data = await twoFactor.completeSignIn(req.body);
  sendSuccess(res, { message: "Login successful", data });
};

const twoFactorStatus = async (req, res) => {
  sendSuccess(res, { message: "Two-step sign-in", data: await twoFactor.status(req.user.userId) });
};

const twoFactorSetup = async (req, res) => {
  sendSuccess(res, { message: "Add this key to your authenticator app", data: await twoFactor.startSetup(req.user.userId) });
};

const twoFactorEnable = async (req, res) => {
  sendSuccess(res, { message: "Two-step sign-in is on", data: await twoFactor.enable(req.user.userId, req.body.code) });
};

const twoFactorDisable = async (req, res) => {
  sendSuccess(res, { message: "Two-step sign-in is off", data: await twoFactor.disable(req.user.userId, req.body) });
};

const twoFactorRecoveryCodes = async (req, res) => {
  sendSuccess(res, { message: "New recovery codes", data: await twoFactor.renewRecoveryCodes(req.user.userId, req.body.code) });
};

module.exports = {
  completeTwoFactor,
  twoFactorStatus,
  twoFactorSetup,
  twoFactorEnable,
  twoFactorDisable,
  twoFactorRecoveryCodes,
  logoutEverywhere,
  deleteAccount,
  googleConfig,
  googleSignIn,
  forgotPassword,
  resetPassword,
  resendVerification,
  verifyEmail,
  requestOtp,
  verifyOtp,
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  changePassword,
};
