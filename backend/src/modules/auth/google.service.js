const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const User = require("../../models/User");
const { claimGuestOrdersQuietly } = require("../orders/guestClaim.service");
const AppError = require("../../errors/AppError");
const { generateToken } = require("../../utils/jwt");

/**
 * "Sign in with Google". The storefront shows Google's button, which hands
 * it an ID token (a JWT signed by Google); this module checks that token
 * against Google's published keys, without any extra package.
 *
 * Turned on by GOOGLE_CLIENT_ID (the OAuth client id from Google Cloud
 * Console, "Web application", with the storefront address as an
 * authorised JavaScript origin).
 */
const GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

const clientId = () => process.env.GOOGLE_CLIENT_ID || null;
const isEnabled = () => Boolean(clientId());

// Google's signing keys, cached for as long as Google says (Cache-Control).
let keyCache = { keys: new Map(), expiresAt: 0 };

const loadKeys = async ({ force = false } = {}) => {
  if (!force && keyCache.expiresAt > Date.now() && keyCache.keys.size) return keyCache.keys;

  let response;
  try {
    response = await fetch(GOOGLE_CERTS_URL);
  } catch {
    throw new AppError("Google sign-in is not reachable right now. Please try again.", 502);
  }
  if (!response.ok) throw new AppError("Google sign-in is not reachable right now. Please try again.", 502);

  const { keys = [] } = await response.json();
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") || "")?.[1] ?? 3600);
  keyCache = {
    keys: new Map(keys.map((jwk) => [jwk.kid, crypto.createPublicKey({ key: jwk, format: "jwk" })])),
    expiresAt: Date.now() + maxAge * 1000,
  };
  return keyCache.keys;
};

/** Clears the cached keys (tests). */
const resetKeyCache = () => {
  keyCache = { keys: new Map(), expiresAt: 0 };
};

/**
 * Checks Google's ID token: signature (RS256, Google's key), issuer,
 * audience (our client id) and expiry, and that Google has verified the email.
 *
 * @returns {{ sub, email, name, picture }}
 */
const verifyIdToken = async (credential) => {
  const header = jwt.decode(credential, { complete: true })?.header;
  if (!header?.kid || header.alg !== "RS256") throw new AppError("Google sign-in failed. Please try again.", 401);

  let keys = await loadKeys();
  // Google rotates keys; a new kid means our copy is old.
  if (!keys.has(header.kid)) keys = await loadKeys({ force: true });
  const key = keys.get(header.kid);
  if (!key) throw new AppError("Google sign-in failed. Please try again.", 401);

  let payload;
  try {
    payload = jwt.verify(credential, key, { algorithms: ["RS256"], audience: clientId(), issuer: GOOGLE_ISSUERS });
  } catch {
    throw new AppError("Google sign-in failed. Please try again.", 401);
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new AppError("Your Google account's email is not verified. Please use another way to sign in.", 401);
  }
  return { sub: payload.sub, email: payload.email.toLowerCase(), name: payload.name || payload.email.split("@")[0], picture: payload.picture };
};

/**
 * Signs in with Google. The account is found by its Google id, then by
 * email (Google has verified it, so the two are linked); otherwise a new
 * customer account is created.
 *
 * @returns {{ user, token, created: boolean }}
 */
const signInWithGoogle = async ({ credential }) => {
  if (!isEnabled()) throw new AppError("Google sign-in is not set up on this store.", 503);
  const profile = await verifyIdToken(credential);

  let user = await User.findOne({ googleId: profile.sub });
  if (!user) {
    user = await User.findOne({ email: profile.email });
    if (user && user.googleId && user.googleId !== profile.sub) {
      throw new AppError("This email is linked to a different Google account.", 409);
    }
  }
  if (user && !user.isActive) throw new AppError("Your account is inactive", 401);

  const created = !user;
  if (!user) {
    user = new User({
      name: profile.name.slice(0, 100).padEnd(2, "."),
      email: profile.email,
      googleId: profile.sub,
      emailVerifiedAt: new Date(),
      avatar: profile.picture ?? null,
      role: "customer",
    });
  } else {
    user.googleId = profile.sub;
    user.emailVerifiedAt = user.emailVerifiedAt ?? new Date();
    if (!user.avatar && profile.picture) user.avatar = profile.picture;
  }
  user.lastLoginAt = new Date();
  await user.save();

  // Google vouches for the email: guest orders placed with it move in (D44).
  const claimedOrders = await claimGuestOrdersQuietly(user);
  return { user: user.toJSON(), token: generateToken(user), created, claimedOrders };
};

module.exports = { isEnabled, clientId, verifyIdToken, signInWithGoogle, resetKeyCache, GOOGLE_CERTS_URL };
