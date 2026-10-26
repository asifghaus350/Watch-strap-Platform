const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { generateToken } = require("../../utils/jwt");
const { isStaff } = require("../../constants/permissions");

/**
 * Two-step sign-in for staff (admin dashboard, item 5): a 6-digit code from
 * an authenticator app (Google Authenticator, Microsoft Authenticator…),
 * time-based as in RFC 6238 (HMAC-SHA1, 30 s, 6 digits), built on Node's
 * crypto with no package.
 *
 * - The secret is stored encrypted (AES-256-GCM, key from JWT_SECRET), and
 *   a code is accepted once only (`lastStep`).
 * - Ten one-time recovery codes are shown once and stored as hashes.
 * - With it on, every way in (password, reset link, Google, mobile code)
 *   ends in a short-lived "challenge" instead of a session; the session
 *   comes from POST /auth/login/2fa with the code. The challenge is signed
 *   with its own key, so it can never be used as a session token.
 */
const ISSUER = "Watch Strap Co.";
const STEP_SECONDS = 30;
const CHALLENGE_LIFE = "5m";
const RECOVERY_CODES = 10;

/* ---------- Base32 (RFC 4648), as authenticator apps expect ---------- */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
};

const base32Decode = (text) => {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Not base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
};

/* ---------- TOTP ---------- */
const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", secret).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(number).padStart(6, "0");
};

/** The step a code belongs to (now, or one step either side for a slow clock), or null. */
const matchStep = (secret, code, now = Date.now()) => {
  const clean = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const step = currentStep(now);
  for (const candidate of [step, step - 1, step + 1]) {
    const expected = Buffer.from(codeAt(secret, candidate));
    if (crypto.timingSafeEqual(expected, Buffer.from(clean))) return candidate;
  }
  return null;
};

/* ---------- Secret at rest ---------- */
const key = () => crypto.createHash("sha256").update(`${process.env.JWT_SECRET}:two-factor-secret`).digest();

const encrypt = (base32) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(base32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64")).join(".");
};

const decrypt = (stored) => {
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
};

const hashCode = (code) => crypto.createHash("sha256").update(String(code).replace(/[\s-]/g, "").toLowerCase()).digest("hex");

const newRecoveryCodes = () =>
  Array.from({ length: RECOVERY_CODES }, () => {
    const hex = crypto.randomBytes(5).toString("hex");
    return `${hex.slice(0, 5)}-${hex.slice(5)}`;
  });

/* ---------- Account settings ---------- */
const loadUser = (userId, fields = "") =>
  User.findById(userId).select(`+twoFactor.secret +twoFactor.pendingSecret +twoFactor.recoveryCodes +twoFactor.lastStep ${fields}`.trim());

const staffUser = async (userId, fields) => {
  const user = await loadUser(userId, fields);
  if (!user || !user.isActive) throw new AppError("User not found", 404);
  if (!isStaff(user)) throw new AppError("Two-step sign-in is for staff accounts", 403);
  return user;
};

const status = async (userId) => {
  const user = await staffUser(userId);
  return {
    enabled: Boolean(user.twoFactor?.enabled),
    enabledAt: user.twoFactor?.enabledAt ?? null,
    recoveryCodesLeft: user.twoFactor?.enabled ? user.twoFactor.recoveryCodes?.length ?? 0 : 0,
  };
};

/** Step 1: a new secret for the app (not active until a code confirms it). */
const startSetup = async (userId) => {
  const user = await staffUser(userId);
  if (user.twoFactor?.enabled) throw new AppError("Two-step sign-in is already on. Turn it off first to use a new phone.", 409);
  const secret = base32Encode(crypto.randomBytes(20));
  user.set("twoFactor.pendingSecret", encrypt(secret));
  await user.save();
  const account = encodeURIComponent(`${ISSUER}:${user.email || user.phone || user.name}`);
  return {
    secret: secret.match(/.{1,4}/g).join(" "),
    otpauthUrl: `otpauth://totp/${account}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`,
  };
};

/** Step 2: the first code from the app turns it on; the recovery codes are shown this once. */
const enable = async (userId, code) => {
  const user = await staffUser(userId);
  if (user.twoFactor?.enabled) throw new AppError("Two-step sign-in is already on", 409);
  if (!user.twoFactor?.pendingSecret) throw new AppError("Start the set-up first", 400);
  const secret = decrypt(user.twoFactor.pendingSecret);
  const step = matchStep(base32Decode(secret), code);
  if (step === null) throw new AppError("That code is not right. Check the time on your phone and try the newest code.", 400);

  const codes = newRecoveryCodes();
  user.set("twoFactor", {
    enabled: true,
    enabledAt: new Date(),
    secret: user.twoFactor.pendingSecret,
    pendingSecret: null,
    recoveryCodes: codes.map(hashCode),
    lastStep: step,
  });
  await user.save();
  return { enabled: true, recoveryCodes: codes };
};

/**
 * A code from the app (each used once) or an unused recovery code (then
 * used up). Updates are conditional, so two requests cannot both use a code.
 */
const useCode = async (user, code) => {
  const twoFactor = user.twoFactor || {};
  const step = matchStep(base32Decode(decrypt(twoFactor.secret)), code);
  if (step !== null) {
    const taken = await User.updateOne(
      { _id: user._id, $or: [{ "twoFactor.lastStep": null }, { "twoFactor.lastStep": { $lt: step } }] },
      { $set: { "twoFactor.lastStep": step } }
    );
    return taken.modifiedCount === 1;
  }
  const hash = hashCode(code);
  if (!(twoFactor.recoveryCodes || []).includes(hash)) return false;
  const used = await User.updateOne({ _id: user._id, "twoFactor.recoveryCodes": hash }, { $pull: { "twoFactor.recoveryCodes": hash } });
  return used.modifiedCount === 1;
};

/** Turning it off needs the password (when the account has one) and a code. */
const disable = async (userId, { password, code }) => {
  const user = await staffUser(userId, "+password");
  if (!user.twoFactor?.enabled) return { enabled: false };
  if (user.password && !(await user.comparePassword(password || ""))) throw new AppError("The password is not right", 400);
  if (!(await useCode(user, code))) throw new AppError("That code is not right", 400);
  await User.updateOne({ _id: user._id }, { $set: { twoFactor: { enabled: false } } });
  return { enabled: false };
};

/** A fresh set of recovery codes (the old ones stop working), after a code. */
const renewRecoveryCodes = async (userId, code) => {
  const user = await staffUser(userId);
  if (!user.twoFactor?.enabled) throw new AppError("Turn on two-step sign-in first", 400);
  if (!(await useCode(user, code))) throw new AppError("That code is not right", 400);
  const codes = newRecoveryCodes();
  await User.updateOne({ _id: user._id }, { $set: { "twoFactor.recoveryCodes": codes.map(hashCode) } });
  return { recoveryCodes: codes };
};

/* ---------- Signing in ---------- */
const challengeKey = () => `${process.env.JWT_SECRET}:two-factor-challenge`;

/**
 * The end of every sign-in: a session, or a challenge when the account has
 * two-step sign-in on. `extra` (claimedOrders, created) rides along with the session.
 */
const sessionOrChallenge = (user, extra = {}) => {
  if (user.twoFactor?.enabled) {
    const challenge = jwt.sign({ sub: user._id.toString(), tv: user.tokenVersion, purpose: "2fa" }, challengeKey(), { expiresIn: CHALLENGE_LIFE });
    return { twoFactorRequired: true, challenge };
  }
  return { user: user.toJSON(), token: generateToken(user), ...extra };
};

/** POST /auth/login/2fa: the challenge and a code (or a recovery code) give the session. */
const completeSignIn = async ({ challenge, code }) => {
  let payload;
  try {
    payload = jwt.verify(challenge, challengeKey());
  } catch {
    throw new AppError("This sign-in has expired. Please sign in again.", 401);
  }
  if (payload.purpose !== "2fa") throw new AppError("This sign-in has expired. Please sign in again.", 401);

  const user = await loadUser(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tv || !user.twoFactor?.enabled) {
    throw new AppError("This sign-in has expired. Please sign in again.", 401);
  }
  if (!(await useCode(user, code))) throw new AppError("That code is not right", 401);

  user.lastLoginAt = new Date();
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: user.lastLoginAt } });
  const fresh = await User.findById(user._id);
  return { user: fresh.toJSON(), token: generateToken(fresh) };
};

module.exports = {
  status,
  startSetup,
  enable,
  disable,
  renewRecoveryCodes,
  sessionOrChallenge,
  completeSignIn,
  // For tests.
  base32Encode,
  base32Decode,
  codeAt,
  currentStep,
};
