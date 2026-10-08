const { rateLimit } = require("express-rate-limit");

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const env = (process.env.NODE_ENV || "").toLowerCase();
const isTest = env === "test";

// Local development (Postman runs, frontend reloads, repeated logins) gets
// ten times the production allowance; limits stay strict everywhere else.
const multiplier = env === "development" ? 10 : 1;

const limitResponse = (message) => ({
  success: false,
  message,
});

/** Applied to the whole API. */
const globalLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 300 * multiplier,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: limitResponse("Too many requests, please try again later"),
});

/** Applied to login and register to slow down credential guessing. */
const authLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10 * multiplier,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: limitResponse(
    "Too many authentication attempts, please try again in 15 minutes"
  ),
});

/** Applied to public forms such as the newsletter sign-up. */
const formLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 20 * multiplier,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: limitResponse("Too many requests, please try again in 15 minutes"),
});

module.exports = {
  globalLimiter,
  authLimiter,
  formLimiter,
};
