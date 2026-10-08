const express = require("express");
const multer = require("multer");

const uploadController = require("./upload.controller");
const uploadConfig = require("../../config/uploads");
const { adminOnly, authenticate } = require("../../middleware/auth");
const AppError = require("../../errors/AppError");
const { maxReviewImages } = require("../../config/commerce");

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

// Review photos: any signed-in customer, a few at a time.
const receiveReviewImages = (req, res, next) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: uploadConfig.maxFileSizeBytes, files: maxReviewImages, fields: 0 },
  }).array("images", maxReviewImages)(req, res, (error) => {
    if (error instanceof multer.MulterError && ["LIMIT_FILE_COUNT", "LIMIT_UNEXPECTED_FILE"].includes(error.code)) {
      return next(new AppError(`Add up to ${maxReviewImages} photos to a review`, 400));
    }
    return next(error);
  });

// Profile photo: any signed-in user, one image.
const receiveAvatar = (req, res, next) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: uploadConfig.maxFileSizeBytes, files: 1, fields: 0 },
  }).array("images", 1)(req, res, (error) => {
    if (error instanceof multer.MulterError && ["LIMIT_FILE_COUNT", "LIMIT_UNEXPECTED_FILE"].includes(error.code)) {
      return next(new AppError("Choose one photo for your profile", 400));
    }
    return next(error);
  });

const router = express.Router();

// POST /api/uploads (admin) — multipart/form-data, field "images" (1–10 files,
// jpg / png / webp, 5 MB each). Returns the URLs to store on products/variants.
router.post("/", adminOnly, receiveImages, uploadController.uploadImages);

// POST /api/uploads/reviews (customer) — up to 3 photos for a review.
router.post("/reviews", authenticate, receiveReviewImages, uploadController.uploadImages);

// POST /api/uploads/avatar (signed in) — one photo; save its URL with PUT /api/auth/profile.
router.post("/avatar", authenticate, receiveAvatar, uploadController.uploadImages);

module.exports = router;
