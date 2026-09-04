const User = require("../models/User");
const { generateToken } = require("../utils/jwt");

/**
 * Normalize email consistently before database operations.
 */
const normalizeEmail = (email) => {
  return email.trim().toLowerCase();
};

/**
 * Register a new customer.
 *
 * Public registration can only create customer accounts.
 * The role is never accepted from the public registration payload.
 */
const registerCustomer = async ({ name, email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    const error = new Error("An account with this email already exists");
    error.statusCode = 409;
    throw error;
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: "customer",
    isActive: true,
  });

  const token = generateToken({
    userId: user._id.toString(),
    role: user.role,
  });

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Authenticate an existing user.
 *
 * Password is explicitly selected because User.password
 * uses select:false in the Mongoose schema.
 */
const loginUser = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
  }).select("+password");

  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 401;
    throw error;
  }

  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = generateToken({
    userId: user._id.toString(),
    role: user.role,
  });

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Get the currently authenticated user's profile.
 */
const getProfile = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 401;
    throw error;
  }

  return user.toJSON();
};

/**
 * Update basic profile information.
 *
 * Email and role are intentionally not changed here.
 * Role changes must be admin-authorized according to the
 * project database/business rules.
 */
const updateProfile = async (userId, { name, avatar }) => {
  const user = await User.findById(userId);

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 401;
    throw error;
  }

  if (name !== undefined) {
    user.name = name.trim();
  }

  if (avatar !== undefined) {
    user.avatar = avatar;
  }

  await user.save();

  return user.toJSON();
};

/**
 * Change the authenticated user's password.
 *
 * Current password must be verified before the new password
 * is persisted.
 */
const changePassword = async (
  userId,
  { currentPassword, newPassword }
) => {
  const user = await User.findById(userId).select("+password");

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 401;
    throw error;
  }

  const isCurrentPasswordValid =
    await user.comparePassword(currentPassword);

  if (!isCurrentPasswordValid) {
    const error = new Error("Current password is incorrect");
    error.statusCode = 401;
    throw error;
  }

  user.password = newPassword;

  await user.save();

  return {
    message: "Password changed successfully",
  };
};

module.exports = {
  registerCustomer,
  loginUser,
  getProfile,
  updateProfile,
  changePassword,
};