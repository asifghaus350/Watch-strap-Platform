const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
};

/**
 * Issue a JWT for a user.
 *
 * Payload:
 * - sub: user id
 * - role: user role (informational; authorization re-reads it from the DB)
 * - tv: token version; bumping User.tokenVersion invalidates older tokens
 * - jti: this token's own id, so signing out can revoke just this token
 *
 * `expiresIn` overrides JWT_EXPIRES_IN (guest checkout's order link).
 */
const generateToken = (user, { expiresIn } = {}) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion,
      jti: crypto.randomUUID(),
    },
    getJwtSecret(),
    { expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || "7d" }
  );
};

/**
 * Verify and decode a JWT. Throws when the token is malformed,
 * has an invalid signature or is expired.
 */
const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

module.exports = {
  generateToken,
  verifyToken,
};
