const { rateLimit } = require("express-rate-limit");

const { RedisRateLimitStore } = require("./redisRateLimitStore");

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

/**
 * With REDIS_URL set (C35), the counts are kept in Redis so that several API
 * servers share them; otherwise each server counts in memory. The client
 * connects in the background and reconnects by itself; until it is ready,
 * and whenever Redis is down, each server counts in its own memory again
 * (redisRateLimitStore.js).
 */
let redisClient = null;

const getRedisClient = () => {
  if (redisClient || !process.env.REDIS_URL) return redisClient;
  const { createClient } = require("redis");
  redisClient = createClient({ url: process.env.REDIS_URL, socket: { connectTimeout: 5000 } });
  let lastWarning = 0;
  redisClient.on("error", (error) => {
    if (Date.now() - lastWarning > 60 * 1000) {
      lastWarning = Date.now();
      console.warn(`[rate limit] Redis error: ${error.message}`);
    }
  });
  redisClient.connect().catch(() => {
    // Logged by the error handler above; the client keeps retrying.
  });
  return redisClient;
};

/** The shared settings, and a Redis store per limiter when Redis is set up. */
const limiter = ({ name, limit, message, client = getRedisClient(), skip = () => isTest }) =>
  rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: limit * multiplier,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip,
    message: limitResponse(message),
    ...(client ? { store: new RedisRateLimitStore({ client, prefix: `ws:rl:${name}:` }) } : {}),
  });

/** Applied to the whole API. */
const globalLimiter = limiter({ name: "global", limit: 300, message: "Too many requests, please try again later" });

/** Applied to login and register to slow down credential guessing. */
const authLimiter = limiter({
  name: "auth",
  limit: 10,
  message: "Too many authentication attempts, please try again in 15 minutes",
});

/** Applied to public forms such as the newsletter sign-up. */
const formLimiter = limiter({ name: "form", limit: 20, message: "Too many requests, please try again in 15 minutes" });

/** Guest checkout and Track order (D44): their own count, apart from sign-in attempts. */
const orderLookupLimiter = limiter({
  name: "orders",
  limit: 30,
  message: "Too many tries, please wait 15 minutes and try again",
});

module.exports = {
  globalLimiter,
  authLimiter,
  formLimiter,
  orderLookupLimiter,
  limiter,
  getRedisClient,
};
