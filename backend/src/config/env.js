/**
 * Validates environment variables at boot so a missing or misspelled
 * variable fails fast with a clear message.
 *
 * In production (NODE_ENV=production) a few more are required, because
 * the shop would otherwise start and quietly misbehave (M10 Part 4):
 * - CLOUDINARY_URL: the host's disk is wiped on every deploy, so photos
 *   saved there would disappear.
 * - CLIENT_URL: the storefront address; without it every browser call is
 *   refused (CORS) and emailed links point to localhost.
 * - JWT_SECRET: at least 32 characters and not the example value, or
 *   sign-in tokens could be forged.
 */
const REQUIRED_VARIABLES = ["MONGODB_URI", "JWT_SECRET"];
const MIN_SECRET_LENGTH = 32;
const EXAMPLE_SECRETS = ["replace_with_a_long_random_string", "change_me", "secret"];

const productionProblems = (env) => {
  const problems = [];
  if (!env.CLOUDINARY_URL) problems.push("CLOUDINARY_URL is not set (photos would be lost on every deploy)");
  if (!env.CLIENT_URL) problems.push("CLIENT_URL is not set (the storefront address, e.g. https://watch-strap.onrender.com)");
  else if (/localhost|127\.0\.0\.1/.test(env.CLIENT_URL)) problems.push("CLIENT_URL points to localhost");
  const secret = env.JWT_SECRET || "";
  if (secret.length < MIN_SECRET_LENGTH || EXAMPLE_SECRETS.includes(secret)) {
    problems.push(`JWT_SECRET must be a random value of at least ${MIN_SECRET_LENGTH} characters`);
  }
  return problems;
};

const validateEnv = (env = process.env) => {
  const missing = REQUIRED_VARIABLES.filter((name) => !env[name]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}. ` +
        "Copy backend/.env.example to backend/.env and fill them in."
    );
  }

  if (env.NODE_ENV === "production") {
    const problems = productionProblems(env);
    if (problems.length) throw new Error(`Not ready for production: ${problems.join("; ")}. See docs/DEPLOYMENT.md.`);
  }

  // Optional, but a typo should stop the server rather than break uploads later.
  require("../modules/uploads/cloudinaryStorage").parseCloudinaryUrl(env.CLOUDINARY_URL);
};

module.exports = validateEnv;
module.exports.productionProblems = productionProblems;
