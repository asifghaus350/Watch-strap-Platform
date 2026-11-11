const RevokedToken = require("../../models/RevokedToken");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { generateToken } = require("../../utils/jwt");
const { sendVerificationQuietly } = require("./emailLinks.service");
const { claimGuestOrdersQuietly } = require("../orders/guestClaim.service");
const { sessionOrChallenge } = require("./twoFactor.service");

const issueSession = (user) => ({
  user: user.toJSON(),
  token: generateToken(user),
});

const getActiveUser = async (userId, { withPassword = false } = {}) => {
  const query = User.findById(userId);

  if (withPassword) {
    query.select("+password");
  }

  const user = await query;

  if (!user) {
    throw new AppError("User not found", 404);
  }

  if (!user.isActive) {
    throw new AppError("Your account is inactive", 401);
  }

  return user;
};

/**
 * Register a new customer. The role is never taken from the request.
 */
const registerCustomer = async ({ name, email, password }) => {
  const existingUser = await User.exists({ email });

  if (existingUser) {
    throw new AppError("An account with this email already exists", 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    role: "customer",
  });

  // The account works straight away; the link only confirms the email.
  await sendVerificationQuietly(user);

  return issueSession(user);
};

/**
 * Authenticate an existing user. The same message is used for an unknown
 * email and a wrong password so accounts cannot be enumerated.
 */
const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid email or password", 401);
  }

  if (!user.isActive) {
    throw new AppError("Your account is inactive", 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  // Guest orders placed with this (verified) email move into the account.
  const claimedOrders = await claimGuestOrdersQuietly(user);
  // Staff with two-step sign-in get a challenge instead (POST /auth/login/2fa).
  return sessionOrChallenge(user, { claimedOrders });
};

const getProfile = async (userId) => {
  const user = await getActiveUser(userId, { withPassword: true });
  return user.toJSON();
};

/**
 * Update basic profile fields. The role is not editable here; a new email
 * needs the current password and is verified again by an emailed link.
 */
const updateProfile = async (userId, { name, avatar, email, phone, currentPassword, whatsappUpdates, cartReminders }) => {
  if ([name, avatar, email, phone, whatsappUpdates, cartReminders].every((value) => value === undefined)) {
    throw new AppError("At least one profile field must be provided", 400);
  }

  const user = await getActiveUser(userId, { withPassword: true });

  if (name !== undefined) {
    user.name = name;
  }

  if (avatar !== undefined) {
    user.avatar = avatar;
  }

  if (whatsappUpdates !== undefined) {
    user.whatsappUpdates = whatsappUpdates;
  }

  if (cartReminders !== undefined) {
    user.cartReminders = cartReminders;
  }

  if (email !== undefined && email !== user.email) {
    // The email signs in to the account, so changing it needs the password.
    if (user.password) {
      if (!currentPassword) throw new AppError("Enter your current password to change your email", 400);
      if (!(await user.comparePassword(currentPassword))) throw new AppError("Current password is incorrect", 401);
    }
    if (await User.exists({ email, _id: { $ne: user._id } })) {
      throw new AppError("An account with this email already exists", 409);
    }
    user.email = email;
    user.emailVerifiedAt = null;
  }
  if (phone !== undefined && (phone || null) !== (user.phone || null)) {
    // An account made by mobile number signs in with it, so it keeps it here.
    if (!user.email) throw new AppError("You sign in with this number, so it cannot be changed here", 400);
    if (phone && (await User.exists({ phone, _id: { $ne: user._id } }))) {
      throw new AppError("This mobile number is already on another account", 409);
    }
    // Added by hand, not confirmed with a code: a contact number only.
    // Sign-in with a code does not use it (otp.service).
    user.phone = phone || undefined;
    user.phoneVerifiedAt = null;
  }
  const emailChanged = user.isModified("email");

  await user.save();
  if (emailChanged) await sendVerificationQuietly(user);

  return user.toJSON();
};

/**
 * Change password after verifying the current one. Bumps tokenVersion so
 * every other session is logged out; returns a fresh token for this one.
 */
const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await getActiveUser(userId, { withPassword: true });

  // An account made by mobile number sets its first password without one.
  if (user.password) {
    if (!currentPassword) throw new AppError("Current password is required", 400);
    if (!(await user.comparePassword(currentPassword))) {
      throw new AppError("Current password is incorrect", 401);
    }
  }

  user.password = newPassword;
  user.tokenVersion += 1;

  await user.save();

  return issueSession(user);
};

/**
 * Signs out this device: the token stops working at once, not only when it
 * expires. Older tokens without an id simply run out.
 */
const logout = async (userId, { jti, expiresAt }) => {
  if (!jti) return;
  await RevokedToken.updateOne(
    { jti },
    { $setOnInsert: { jti, userId, expiresAt: expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } },
    { upsert: true }
  );
};

/** Signs out every device, this one included. */
const logoutEverywhere = async (userId) => {
  const user = await getActiveUser(userId);
  user.tokenVersion += 1;
  await user.save();
};

module.exports = {
  logout,
  logoutEverywhere,
  registerCustomer,
  loginUser,
  getProfile,
  updateProfile,
  changePassword,
};
