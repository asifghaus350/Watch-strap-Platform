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

  // Longest side, in pixels, after processing (modules/uploads/imageProcessor.js).
  sizes: {
    // Product, review and gallery photos, with a thumbnail for listings.
    photo: { maxSize: 1600, thumbnail: true },
    // Profile photos are shown small.
    avatar: { maxSize: 512, thumbnail: false },
  },
};

module.exports = uploadConfig;
