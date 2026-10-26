const RevokedToken = require("../models/RevokedToken");
const User = require("../models/User");
const AppError = require("../errors/AppError");
const { verifyToken } = require("../utils/jwt");
const { isStaff, rolesFor } = require("../constants/permissions");

const readBearerToken = (req) => {
  const header = req.headers.authorization;

  if (!header) {
    return null;
  }

  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new AppError("Invalid authorization format", 401);
  }

  return token;
};

const GUEST_PATHS = /^\/api\/(orders|payments)(\/|\?|$)/;

/**
 * Requires a valid JWT. Loads the user so that deactivated accounts and
 * tokens issued before a password change or "sign out everywhere"
 * (tokenVersion) are rejected, and refuses a token that was signed out.
 */
const authenticate = async (req, res, next) => {
  const token = readBearerToken(req);

  if (!token) {
    throw new AppError("Authentication required", 401);
  }

  // JWT errors are mapped to 401 by the error middleware.
  const payload = verifyToken(token);

  const [user, revoked] = await Promise.all([
    User.findById(payload.sub).select("role isActive tokenVersion isGuest"),
    payload.jti ? RevokedToken.exists({ jti: payload.jti }) : null,
  ]);

  if (!user || !user.isActive || user.tokenVersion !== payload.tv || revoked) {
    throw new AppError("Invalid or expired authentication token", 401);
  }

  // A guest checkout's token (D44) opens only its order and the order's payment.
  if (user.isGuest && !GUEST_PATHS.test(req.originalUrl)) {
    throw new AppError("This link only opens your order. Sign in or create an account for the rest of the store.", 403);
  }

  req.user = {
    userId: user._id.toString(),
    role: user.role,
    isGuest: Boolean(user.isGuest),
  };
  // This token's id and expiry, for signing it out.
  req.auth = {
    jti: payload.jti,
    expiresAt: payload.exp ? new Date(payload.exp * 1000) : null,
    // When this session began (closing an account without a password needs a recent one).
    issuedAt: payload.iat ? new Date(payload.iat * 1000) : null,
  };

  return next();
};

/**
 * Restricts a route to the given roles. Must run after authenticate.
 */
const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }

    if (!roles.includes(req.user.role)) {
      throw new AppError("You are not authorized to perform this action", 403);
    }

    return next();
  };

/** Shorthand for the most common guard: logged-in admin. */
const adminOnly = [authenticate, authorize("admin")];

/** Staff who may work in an area (D45, constants/permissions.js); admins always may. */
const allow = (area) => authorize(...rolesFor(area));
const staffOnly = (area) => [authenticate, allow(area)];

/**
 * For public routes that behave differently for admins (e.g. showing
 * inactive records). Sets req.user when a valid token is sent; otherwise
 * the request continues as anonymous. A stale token must not break the
 * storefront, so token errors are ignored here.
 */
const optionalAuth = async (req, res, next) => {
  try {
    await authenticate(req, res, () => {});
  } catch {
    req.user = undefined;
  }

  return next();
};

/**
 * True when an admin asked for inactive records with ?includeInactive=true.
 * Customers and anonymous users always get active records only.
 */
const wantsInactive = (req) =>
  req.query.includeInactive === "true" && isStaff(req.user);

module.exports = {
  authenticate,
  authorize,
  adminOnly,
  allow,
  staffOnly,
  optionalAuth,
  wantsInactive,
};
