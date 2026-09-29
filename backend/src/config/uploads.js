const path = require("path");

/**
 * Where uploaded images are stored and how large they may be.
 * UPLOAD_DIR can point elsewhere (tests use a temporary folder).
 */
const uploadConfig = {
  dir: process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads"),

  // URL prefix the files are served under by app.js.
  publicPath: "/uploads",

  maxFileSizeBytes: 5 * 1024 * 1024,

  maxFilesPerRequest: 10,
};

module.exports = uploadConfig;
