// Loaded by Jest before every test file (see "setupFiles" in package.json).
const os = require("os");
const path = require("path");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_not_for_production";
process.env.JWT_EXPIRES_IN = "1h";

// Uploaded test images go to a throwaway folder, never backend/uploads.
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `watch-strap-test-uploads-${process.pid}`);
