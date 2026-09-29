const express = require("express");
const multer = require("multer");

const uploadController = require("./upload.controller");
const uploadConfig = require("../../config/uploads");
const { adminOnly } = require("../../middleware/auth");

// Files stay in memory until their bytes are checked; nothing touches the
// disk unless it is a real image. Limits stop oversized uploads early.
const receiveImages = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: uploadConfig.maxFileSizeBytes,
    files: uploadConfig.maxFilesPerRequest,
    fields: 0,
  },
}).array("images", uploadConfig.maxFilesPerRequest);

const router = express.Router();

// POST /api/uploads (admin) — multipart/form-data, field "images" (1–10 files,
// jpg / png / webp, 5 MB each). Returns the URLs to store on products/variants.
router.post("/", adminOnly, receiveImages, uploadController.uploadImages);

module.exports = router;
