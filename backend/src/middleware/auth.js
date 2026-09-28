const User = require("../models/User");
const AppError = require("../errors/AppError");
const { verifyToken } = require("../utils/jwt");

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

/**
 * Requires a valid JWT. Loads the user so that deactivated accounts and
 * tokens issued before a password change (tokenVersion) are rejected.
 */
const authenticate = async (req, res, next) => {
  const token = readBearerToken(req);

  if (!token) {
    throw new AppError("Authentication required", 401);
  }

  // JWT errors are mapped to 401 by the error middleware.
  const payload = verifyToken(token);

  const user = await User.findById(payload.sub).select(
    "role isActive tokenVersion"
  );

  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    throw new AppError("Invalid or expired authentication token", 401);
  }

  req.user = {
    userId: user._id.toString(),
    role: user.role,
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

module.exports = {
  authenticate,
  authorize,
  adminOnly,
};
