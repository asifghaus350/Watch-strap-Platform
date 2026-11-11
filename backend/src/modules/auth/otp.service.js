const crypto = require("crypto");
const { sessionOrChallenge } = require("./twoFactor.service");

const OtpCode = require("../../models/OtpCode");
const User = require("../../models/User");
const { claimGuestOrdersQuietly } = require("../orders/guestClaim.service");
const AppError = require("../../errors/AppError");
const { canSendSms, sendOtpSms, isDevelopment } = require("./sms");

/** Rules for sign-in codes. */
const OTP = Object.freeze({
  length: 6,
  validForMs: 5 * 60 * 1000,
  // Before another code can be sent to the same number.
  resendAfterMs: 30 * 1000,
  // Codes per number per hour.
  maxPerHour: 5,
  // Wrong guesses before a code stops working.
  maxAttempts: 5,
});

const hashCode = (phone, code) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${phone}:${code}`).digest("hex");

const newCode = () => String(crypto.randomInt(0, 10 ** OTP.length)).padStart(OTP.length, "0");

const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Sends a sign-in code to a mobile number, whether or not an account uses
 * it yet (the reply is the same either way, so numbers cannot be probed).
 *
 * @returns {{ phone, expiresIn, resendIn, devCode? }} seconds; devCode only in development and tests
 */
const requestCode = async (phone) => {
  if (!canSendSms()) {
    throw new AppError("Sign-in by mobile number is not available yet. Please use your email.", 503);
  }

  const now = Date.now();
  const latest = await OtpCode.findOne({ phone }).sort({ createdAt: -1 }).lean();
  if (latest && now - latest.createdAt.getTime() < OTP.resendAfterMs) {
    const wait = Math.ceil((OTP.resendAfterMs - (now - latest.createdAt.getTime())) / 1000);
    throw new AppError(`Please wait ${wait} seconds before asking for a new code`, 429);
  }
  const sentLastHour = await OtpCode.countDocuments({ phone, createdAt: { $gte: new Date(now - 60 * 60 * 1000) } });
  if (sentLastHour >= OTP.maxPerHour) {
    throw new AppError("Too many codes asked for this number. Please try again in an hour.", 429);
  }

  const code = newCode();
  const saved = await OtpCode.create({ phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + OTP.validForMs) });
  try {
    await sendOtpSms(phone, code);
  } catch (error) {
    // Not sent: it must not count against the resend wait or the hourly limit.
    await OtpCode.deleteOne({ _id: saved._id });
    throw error;
  }

  return {
    phone,
    expiresIn: OTP.validForMs / 1000,
    resendIn: OTP.resendAfterMs / 1000,
    ...(isDevelopment() ? { devCode: code } : {}),
  };
};

/**
 * Checks a code. An existing account is signed in. A new number needs a
 * name first: without one the reply is { needsName: true } and the code
 * stays valid, so the app can ask for the name and send the code again.
 *
 * @returns {{ needsName: true } | { user, token, created: boolean }}
 */
const verifyCode = async ({ phone, code, name }) => {
  const otp = await OtpCode.findOne({ phone, consumedAt: null }).sort({ createdAt: -1 });
  if (!otp || otp.expiresAt.getTime() <= Date.now()) {
    throw new AppError("This code has expired. Ask for a new one.", 400);
  }
  if (otp.attempts >= OTP.maxAttempts) {
    throw new AppError("Too many wrong tries. Ask for a new code.", 429);
  }
  if (!sameHash(otp.codeHash, hashCode(phone, code))) {
    otp.attempts += 1;
    await otp.save();
    const left = OTP.maxAttempts - otp.attempts;
    throw new AppError(left > 0 ? `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Ask for a new code.", 400);
  }

  let user = await User.findOne({ phone });
  // A number typed into a profile was never confirmed: whoever proves it
  // with a code does not get that account. The number leaves it, and the
  // code signs in to (or makes) the number's own account.
  if (user && !user.phoneVerifiedAt) {
    if (!name) return { needsName: true };
    await User.updateOne({ _id: user._id, phoneVerifiedAt: null }, { $unset: { phone: 1 } });
    user = null;
  }
  if (user && !user.isActive) throw new AppError("Your account is inactive", 401);
  if (!user && !name) return { needsName: true };

  otp.consumedAt = new Date();
  await otp.save();

  const created = !user;
  if (!user) {
    user = await User.create({ name, phone, phoneVerifiedAt: new Date(), role: "customer" });
  } else {
    user.phoneVerifiedAt = user.phoneVerifiedAt ?? new Date();
  }
  user.lastLoginAt = new Date();
  await user.save();

  // An account that also has a verified email gets its guest orders (D44).
  const claimedOrders = await claimGuestOrdersQuietly(user);
  return sessionOrChallenge(user, { created, claimedOrders });
};

module.exports = { OTP, requestCode, verifyCode };
