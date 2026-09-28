const User = require("../../models/User");
const AppError = require("../../errors/AppError");

const findUserOrThrow = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError("User not found", 404);
  }

  return user;
};

const getUserById = async (userId) => {
  const user = await findUserOrThrow(userId);
  return user.toJSON();
};

/**
 * Activate or deactivate an account. Deactivation bumps tokenVersion so the
 * user's existing tokens stop working immediately.
 */
const updateUserStatus = async (targetUserId, isActive, requestingUserId) => {
  if (!isActive && targetUserId === requestingUserId) {
    throw new AppError("You cannot deactivate your own account", 400);
  }

  const user = await findUserOrThrow(targetUserId);

  if (user.isActive !== isActive) {
    user.isActive = isActive;

    if (!isActive) {
      user.tokenVersion += 1;
    }

    await user.save();
  }

  return user.toJSON();
};

module.exports = {
  getUserById,
  updateUserStatus,
};
