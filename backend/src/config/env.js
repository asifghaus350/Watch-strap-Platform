/**
 * Validates required environment variables at boot so a missing or
 * misspelled variable fails fast with a clear message.
 */
const REQUIRED_VARIABLES = ["MONGODB_URI", "JWT_SECRET"];

const validateEnv = () => {
  const missing = REQUIRED_VARIABLES.filter((name) => !process.env[name]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}. ` +
        "Copy backend/.env.example to backend/.env and fill them in."
    );
  }

  // Optional, but a typo should stop the server rather than break uploads later.
  require("../modules/uploads/cloudinaryStorage").parseCloudinaryUrl();
};

module.exports = validateEnv;
