const User = require("../models/User");

const getUserById = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  return user.toJSON();
};

const updateUserStatus = async (targetUserId, isActive, requestingUserId) => {
  const user = await User.findById(targetUserId);

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (!isActive && targetUserId.toString() === requestingUserId.toString()) {
    const error = new Error("You cannot deactivate your own account");
    error.statusCode = 400;
    throw error;
  }

  user.isActive = isActive;

  await user.save();

  return user.toJSON();
};

module.exports = {
  getUserById,
  updateUserStatus,
};