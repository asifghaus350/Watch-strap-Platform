const mongoose = require("mongoose");
const multer = require("multer");

const uploadConfig = require("../config/uploads");

const JWT_ERRORS = new Set([
  "TokenExpiredError",
  "JsonWebTokenError",
  "NotBeforeError",
]);

const MAX_MB = uploadConfig.maxFileSizeBytes / (1024 * 1024);

const MULTER_ERRORS = {
  LIMIT_FILE_SIZE: { status: 413, message: `Each image must be ${MAX_MB} MB or smaller` },
  LIMIT_FILE_COUNT: {
    status: 400,
    message: `Upload at most ${uploadConfig.maxFilesPerRequest} images at a time`,
  },
  LIMIT_UNEXPECTED_FILE: { status: 400, message: "Send images in the 'images' field" },
  LIMIT_FIELD_COUNT: { status: 400, message: "Only image files are accepted" },
};

/**
 * Converts any thrown error into the standard error envelope:
 * { success: false, message, errors? }
 */
const toHttpError = (err) => {
  // body-parser errors carry a statusCode too, so check them first.
  if (err.type === "entity.parse.failed") {
    return { status: 400, message: "Request body is not valid JSON" };
  }

  if (err.type === "entity.too.large") {
    return { status: 413, message: "Request body is too large" };
  }

  if (err instanceof multer.MulterError) {
    // Multer reports "too many files in the right field" as an unexpected file.
    if (err.code === "LIMIT_UNEXPECTED_FILE" && err.field === "images") {
      return MULTER_ERRORS.LIMIT_FILE_COUNT;
    }
    return MULTER_ERRORS[err.code] || { status: 400, message: "Invalid file upload" };
  }

  if (err.isOperational || err.statusCode) {
    return {
      status: err.statusCode || 400,
      message: err.message,
      errors: err.errors,
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, message: `Invalid ${err.path}` };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      message: "Validation failed",
      errors: Object.values(err.errors).map((error) => ({
        field: error.path,
        message: error.message,
      })),
    };
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || err.keyPattern || {});
    return {
      status: 409,
      message: fields.length
        ? `A record with the same ${fields.join(", ")} already exists`
        : "Duplicate record",
    };
  }

  if (JWT_ERRORS.has(err.name)) {
    return { status: 401, message: "Invalid or expired authentication token" };
  }

  return { status: 500, message: "Internal server error" };
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const { status, message, errors } = toHttpError(err);

  if (status >= 500 && process.env.NODE_ENV !== "test") {
    console.error(err);
  }

  const body = { success: false, message };

  if (errors) {
    body.errors = errors;
  }

  if (status >= 500 && process.env.NODE_ENV === "development") {
    body.stack = err.stack;
  }

  res.status(status).json(body);
};

const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

module.exports = {
  errorHandler,
  notFound,
};
