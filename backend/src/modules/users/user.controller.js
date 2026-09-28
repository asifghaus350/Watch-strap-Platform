const userService = require("./user.service");
const { sendSuccess } = require("../../utils/response");

const getUserById = async (req, res) => {
  const user = await userService.getUserById(req.params.id);

  sendSuccess(res, { message: "User retrieved successfully", data: { user } });
};

const updateUserStatus = async (req, res) => {
  const { isActive } = req.body;

  const user = await userService.updateUserStatus(
    req.params.id,
    isActive,
    req.user.userId
  );

  sendSuccess(res, {
    message: `User ${isActive ? "activated" : "deactivated"} successfully`,
    data: { user },
  });
};

module.exports = {
  getUserById,
  updateUserStatus,
};
