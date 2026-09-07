const userService = require("../services/userService");

const getUserById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.userId);

    return res.status(200).json({
      success: true,
      message: "User retrieved successfully",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const user = await userService.updateUserStatus(
  req.params.userId,
  req.body.isActive,
  req.user.userId
);

    return res.status(200).json({
      success: true,
      message: `User ${
        req.body.isActive ? "activated" : "deactivated"
      } successfully`,
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUserById,
  updateUserStatus,
};