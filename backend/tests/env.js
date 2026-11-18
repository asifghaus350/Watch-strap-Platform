// Loaded by Jest before every test file (see "setupFiles" in package.json).
const os = require("os");
const path = require("path");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_not_for_production";
process.env.JWT_EXPIRES_IN = "1h";

// Uploaded test images go to a throwaway folder, never backend/uploads.
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `watch-strap-test-uploads-${process.pid}`);

// The MongoDB driver (7.6+, from mongoose 9.11) loads Node's os module with a
// dynamic import(), which Jest's module sandbox cannot run, and the handshake
// then goes out without its driver metadata. Hand it os directly; the live
// app runs outside Jest and is not affected.
const mongoose = require("mongoose");
const withOs = (options = {}) => ({ runtimeAdapters: { os }, ...options });
const connect = mongoose.connect.bind(mongoose);
const createConnection = mongoose.createConnection.bind(mongoose);
mongoose.connect = (uri, options) => connect(uri, withOs(options));
mongoose.createConnection = (uri, options) => createConnection(uri, withOs(options));
