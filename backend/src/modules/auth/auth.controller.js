const authService = require("./auth.service");
const { sendSuccess } = require("../../utils/response");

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

  sendSuccess(res, { message: "Login successful", data });
};

/**
 * JWTs are stateless: the client discards its token. The endpoint exists so
 * the client has one place to call and so a server-side revocation strategy
 * can be added later without changing the API.
 */
const logout = async (req, res) => {
  sendSuccess(res, { message: "Logout successful" });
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

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  changePassword,
};
