const { rateLimit } = require("express-rate-limit");

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const isTest = process.env.NODE_ENV === "test";

const limitResponse = (message) => ({
  success: false,
  message,
});

/** Applied to the whole API. */
const globalLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: limitResponse("Too many requests, please try again later"),
});

/** Applied to login and register to slow down credential guessing. */
const authLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: limitResponse(
    "Too many authentication attempts, please try again in 15 minutes"
  ),
});

module.exports = {
  globalLimiter,
  authLimiter,
};
