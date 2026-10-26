const User = require("../../models/User");
const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { COUNTED_ORDERS, NET_TOTAL } = require("../admin/salesFilter");
const { STAFF_ROLES } = require("../../constants/permissions");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findUserOrThrow = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError("User not found", 404);
  }

  return user;
};

/**
 * Orders and spend per user. Spend counts the same orders as revenue
 * (not cancelled or returned, online orders only once paid).
 */
const orderStats = async (userIds) => {
  const rows = await Order.aggregate([
    { $match: { userId: { $in: userIds } } },
    {
      $group: {
        _id: "$userId",
        orderCount: { $sum: 1 },
        totalSpent: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $not: [{ $in: ["$orderStatus", COUNTED_ORDERS.orderStatus.$nin] }] },
                  { $or: [{ $eq: ["$paymentMethod", "cod"] }, { $eq: ["$paymentStatus", "paid"] }] },
                ],
              },
              NET_TOTAL,
              0,
            ],
          },
        },
        lastOrderAt: { $max: "$createdAt" },
      },
    },
  ]);

  return new Map(rows.map((row) => [String(row._id), row]));
};

const withStats = (user, stats) => {
  const row = stats.get(String(user._id));
  return {
    ...user,
    // A guest checkout (D44) has no account email; show the one typed at checkout.
    email: user.email ?? user.guestEmail,
    isGuest: Boolean(user.isGuest),
    orderCount: row?.orderCount ?? 0,
    totalSpent: row?.totalSpent ?? 0,
    lastOrderAt: row?.lastOrderAt ?? null,
  };
};

/**
 * The admin list's filters, shared with the customers CSV. role "guest"
 * lists guest checkouts (D44, one per order); other lists leave them out
 * unless a search is given, so a guest is found by name or email.
 */
const userFilter = ({ search, role, isActive }) => {
  const filter = {};
  if (role === "guest") filter.isGuest = true;
  else {
    // "staff": every staff role (D45).
    if (role) filter.role = role === "staff" ? { $in: STAFF_ROLES } : role;
    if (!search) filter.isGuest = { $ne: true };
  }
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }, { guestEmail: pattern }];
  }
  return filter;
};

/** Admin list: newest first, searchable by name, email or mobile, with order stats. */
const listUsers = async ({ search, role, isActive, page = 1, limit = 20 }) => {
  const filter = userFilter({ search, role, isActive });

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("name email phone role isActive lastLoginAt createdAt isGuest guestEmail")
      .lean(),
    User.countDocuments(filter),
  ]);

  const stats = await orderStats(users.map((user) => user._id));

  return {
    items: users.map((user) => withStats(user, stats)),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getUserById = async (userId) => {
  const user = (await findUserOrThrow(userId)).toJSON();
  const stats = await orderStats([user._id]);
  return withStats(user, stats);
};

/** An admin creates an account directly (e.g. a phone order, or a new staff member). */
const createUser = async ({ name, email, password, role }) => {
  if (await User.exists({ email })) {
    throw new AppError("An account with this email already exists", 409);
  }

  const user = await User.create({ name, email, password, role });
  return getUserById(user._id);
};

/**
 * Name and role only. An admin cannot remove their own admin role, so the
 * store can never be left without anyone able to sign in to the panel.
 */
const updateUser = async (targetUserId, { name, role }, requestingUserId) => {
  if (role && role !== "admin" && targetUserId === requestingUserId) {
    throw new AppError("You cannot remove your own admin role", 400);
  }

  const user = await findUserOrThrow(targetUserId);
  if (name !== undefined) user.name = name;
  if (role !== undefined) user.role = role;
  await user.save();

  return getUserById(user._id);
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

  return getUserById(user._id);
};

module.exports = {
  userFilter,
  orderStats,
  withStats,
  listUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
};
