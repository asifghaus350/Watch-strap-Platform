/**
 * Which browser origins may call the API.
 *
 * - CLIENT_URL: the storefront's address. Several can be given, separated
 *   by commas (e.g. "https://watchstrap.in,https://www.watchstrap.in").
 * - In development, any http://localhost:<port> (or 127.0.0.1) is allowed
 *   as well, because Vite moves to the next free port (5174, 5175...) when
 *   5173 is taken by another project.
 *
 * Read on every request, so a test can switch NODE_ENV or CLIENT_URL.
 */
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const allowedOrigins = () =>
  (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

/** Requests without an Origin (curl, server-to-server) are not CORS requests. */
const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (allowedOrigins().includes(origin)) return true;
  return process.env.NODE_ENV === "development" && LOCAL_ORIGIN.test(origin);
};

module.exports = { isAllowedOrigin, allowedOrigins };
