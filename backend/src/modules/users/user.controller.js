const userService = require("./user.service");
const { sendSuccess } = require("../../utils/response");

const listUsers = async (req, res) => {
  const { items, meta } = await userService.listUsers({
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
    role: req.query.role,
    isActive: req.query.isActive === undefined ? undefined : req.query.isActive === "true",
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });

  sendSuccess(res, { message: "Users retrieved successfully", data: items, meta });
};

const getUserById = async (req, res) => {
  const user = await userService.getUserById(req.params.id);

  sendSuccess(res, { message: "User retrieved successfully", data: { user } });
};

const createUser = async (req, res) => {
  const user = await userService.createUser(req.body);

  sendSuccess(res, { status: 201, message: "User created successfully", data: { user } });
};

const updateUser = async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user.userId);

  sendSuccess(res, { message: "User updated successfully", data: { user } });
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
  listUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
};
