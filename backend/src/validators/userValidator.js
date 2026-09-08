const mongoose = require("mongoose");

const createValidationError = (errors) => {
  const error = new Error("Validation failed");
  error.statusCode = 400;
  error.errors = errors;
  return error;
};

const validateUserId = (req, res, next) => {
  const { userId } = req.params;
  const errors = {};

  if (!userId) {
    errors.userId = "User ID is required";
  } else if (!mongoose.Types.ObjectId.isValid(userId)) {
    errors.userId = "Invalid user ID";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

const validateUserStatus = (req, res, next) => {
  const { isActive } = req.body || {};
  const errors = {};

  if (typeof isActive !== "boolean") {
    errors.isActive = "isActive must be a boolean";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

module.exports = {
  validateUserId,
  validateUserStatus,
};