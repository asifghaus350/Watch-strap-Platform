const crypto = require("crypto");
const { sessionOrChallenge } = require("./twoFactor.service");

const AuthToken = require("../../models/AuthToken");
const User = require("../../models/User");
const { claimGuestOrdersQuietly } = require("../orders/guestClaim.service");
const AppError = require("../../errors/AppError");
const { appUrl, canSendEmail, isDevelopment, sendEmail } = require("../email/mailer");
const { passwordResetEmail, verifyEmailEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");

/** Rules for emailed links. */
const LINKS = Object.freeze({
  password_reset: { validForMs: 30 * 60 * 1000 },
  email_verify: { validForMs: 24 * 60 * 60 * 1000 },
  // Before another link of the same kind can be sent to the same account.
  resendAfterMs: 60 * 1000,
  // Links of one kind per account per hour.
  maxPerHour: 5,
});

const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");

/** Whether another link may be sent now; `wait` is in seconds when not. */
const sendingAllowed = async (userId, purpose) => {
  const now = Date.now();
  const recent = await AuthToken.find({ userId, purpose, createdAt: { $gte: new Date(now - 60 * 60 * 1000) } })
    .sort({ createdAt: -1 })
    .select("createdAt")
    .lean();
  if (recent.length >= LINKS.maxPerHour) return { allowed: false, wait: 60 * 60 };
  const since = recent[0] ? now - recent[0].createdAt.getTime() : Infinity;
  if (since < LINKS.resendAfterMs) return { allowed: false, wait: Math.ceil((LINKS.resendAfterMs - since) / 1000) };
  return { allowed: true };
};

/** Makes a link for the user; earlier unused links of the same kind stop working. */
const createLink = async (user, purpose, path) => {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  await AuthToken.updateMany({ userId: user._id, purpose, usedAt: null }, { usedAt: now });
  await AuthToken.create({
    userId: user._id,
    purpose,
    tokenHash: hash(token),
    email: user.email,
    expiresAt: new Date(now.getTime() + LINKS[purpose].validForMs),
  });
  return appUrl(`${path}?token=${token}`);
};

/** Uses a link once: the token must exist, be unused and unexpired. */
const useLink = (purpose, token) =>
  AuthToken.findOneAndUpdate(
    { tokenHash: hash(token), purpose, usedAt: null, expiresAt: { $gt: new Date() } },
    { usedAt: new Date() },
    { returnDocument: "after" }
  ).lean();

/* ---------- Password reset ---------- */

/**
 * Emails a reset link when an active account uses this email. The answer
 * is the same either way, so the form cannot be used to find accounts.
 * A link asked for too soon after the last one is quietly not sent.
 *
 * @returns {{ devUrl?: string }} the link itself, in development and tests only
 */
const forgotPassword = async ({ email }) => {
  if (!canSendEmail()) {
    throw new AppError("Email is not set up on this store yet. Please contact us to reset your password.", 503);
  }

  const user = await User.findOne({ email, isActive: true });
  if (!user || !(await sendingAllowed(user._id, "password_reset")).allowed) return {};

  const url = await createLink(user, "password_reset", "/reset-password");
  const { storeName } = await getSettings();
  try {
    await sendEmail({ to: user.email, ...passwordResetEmail({ storeName, name: user.name.split(" ")[0], url, minutes: 30 }) });
  } catch (error) {
    // Telling the visitor would reveal that the account exists.
    console.error("Could not send the password reset email:", error.message);
    return {};
  }
  return isDevelopment() ? { devUrl: url } : {};
};

/**
 * Sets a new password from a reset link and signs the user in. Every other
 * session ends (tokenVersion). The link also proves the email belongs to
 * the user, so it counts as verified.
 */
const resetPassword = async ({ token, password }) => {
  const link = await useLink("password_reset", token);
  const user = link ? await User.findById(link.userId).select("+password") : null;
  if (!user || !user.isActive || user.email !== link.email) {
    throw new AppError("This reset link has expired or was already used. Ask for a new one.", 400);
  }

  user.password = password;
  user.tokenVersion += 1;
  user.emailVerifiedAt = user.emailVerifiedAt ?? new Date();
  user.lastLoginAt = new Date();
  await user.save();

  // The link proved the email, so guest orders placed with it move in (D44).
  const claimedOrders = await claimGuestOrdersQuietly(user);
  // A reset link alone never opens an account with two-step sign-in.
  return sessionOrChallenge(user, { claimedOrders });
};

/* ---------- Email verification ---------- */

/**
 * Emails a verification link to the account's email. Quietly does nothing
 * for an account without an email, an already verified one, or when the
 * store cannot send email.
 *
 * @returns {{ sent: boolean, devUrl?: string, wait?: number }}
 */
const sendVerification = async (user, { throttle = true } = {}) => {
  if (!user.email || user.emailVerifiedAt || !canSendEmail()) return { sent: false };
  if (throttle) {
    const check = await sendingAllowed(user._id, "email_verify");
    if (!check.allowed) return { sent: false, wait: check.wait };
  }

  const url = await createLink(user, "email_verify", "/verify-email");
  const { storeName } = await getSettings();
  await sendEmail({ to: user.email, ...verifyEmailEmail({ storeName, name: user.name.split(" ")[0], url, hours: 24 }) });
  return { sent: true, ...(isDevelopment() ? { devUrl: url } : {}) };
};

/** Sends a verification link without failing the request that caused it (sign-up, email change). */
/** At sign-up or an email change, only while Store settings' confirmEmails is on. */
const sendVerificationQuietly = async (user) => {
  if (!(await getSettings()).confirmEmails) return;
  await sendVerification(user).catch((error) => console.error("Could not send the verification email:", error.message));
};

/** "Send the link again" from the account. */
const resendVerification = async (userId) => {
  const user = await User.findOne({ _id: userId, isActive: true });
  if (!user) throw new AppError("User not found", 404);
  if (!user.email) throw new AppError("Add an email to your account first", 400);
  if (user.emailVerifiedAt) return { alreadyVerified: true };
  if (!canSendEmail()) throw new AppError("Email is not set up on this store yet.", 503);

  const result = await sendVerification(user);
  if (result.wait) {
    throw new AppError(
      result.wait > 60 ? "Too many links asked for. Please try again in an hour." : `Please wait ${result.wait} seconds before asking for another link`,
      429
    );
  }
  return { devUrl: result.devUrl };
};

/** Confirms the email from the link. It must still be the account's email. */
const verifyEmail = async ({ token }) => {
  const link = await useLink("email_verify", token);
  if (!link) throw new AppError("This link has expired or was already used. Ask for a new one from your account.", 400);

  const user = await User.findById(link.userId);
  if (!user || !user.isActive) throw new AppError("This link has expired or was already used. Ask for a new one from your account.", 400);
  if (user.email !== link.email) throw new AppError("This link is for an email your account no longer uses.", 400);

  if (!user.emailVerifiedAt) {
    user.emailVerifiedAt = new Date();
    await user.save();
  }
  const claimedOrders = await claimGuestOrdersQuietly(user);
  return { user: user.toJSON(), claimedOrders };
};

module.exports = { LINKS, forgotPassword, resetPassword, sendVerification, sendVerificationQuietly, resendVerification, verifyEmail };
