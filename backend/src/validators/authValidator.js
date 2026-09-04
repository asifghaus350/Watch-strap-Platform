const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createValidationError = (errors) => {
  const error = new Error("Validation failed");
  error.statusCode = 400;
  error.errors = errors;
  return error;
};

const validateRegister = (req, res, next) => {
  const { name, email, password } = req.body || {};
  const errors = {};

  if (typeof name !== "string" || !name.trim()) {
    errors.name = "Name is required";
  } else if (name.trim().length < 2) {
    errors.name = "Name must be at least 2 characters long";
  } else if (name.trim().length > 100) {
    errors.name = "Name cannot exceed 100 characters";
  }

  if (typeof email !== "string" || !email.trim()) {
    errors.email = "Email is required";
  } else if (!emailRegex.test(email.trim().toLowerCase())) {
    errors.email = "Please provide a valid email address";
  }

  if (typeof password !== "string" || !password) {
    errors.password = "Password is required";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters long";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

const validateLogin = (req, res, next) => {
  const { email, password } = req.body || {};
  const errors = {};

  if (typeof email !== "string" || !email.trim()) {
    errors.email = "Email is required";
  } else if (!emailRegex.test(email.trim().toLowerCase())) {
    errors.email = "Please provide a valid email address";
  }

  if (typeof password !== "string" || !password) {
    errors.password = "Password is required";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

const validateProfileUpdate = (req, res, next) => {
  const { name, avatar } = req.body || {};
  const errors = {};

  if (name === undefined && avatar === undefined) {
    errors.body = "At least one profile field must be provided";
  }

  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim()) {
      errors.name = "Name cannot be empty";
    } else if (name.trim().length < 2) {
      errors.name = "Name must be at least 2 characters long";
    } else if (name.trim().length > 100) {
      errors.name = "Name cannot exceed 100 characters";
    }
  }

  if (avatar !== undefined && avatar !== null && typeof avatar !== "string") {
    errors.avatar = "Avatar must be a valid string";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

const validateChangePassword = (req, res, next) => {
  const { currentPassword, newPassword } = req.body || {};
  const errors = {};

  if (typeof currentPassword !== "string" || !currentPassword) {
    errors.currentPassword = "Current password is required";
  }

  if (typeof newPassword !== "string" || !newPassword) {
    errors.newPassword = "New password is required";
  } else if (newPassword.length < 8) {
    errors.newPassword = "New password must be at least 8 characters long";
  }

  if (
    typeof currentPassword === "string" &&
    typeof newPassword === "string" &&
    currentPassword === newPassword
  ) {
    errors.newPassword =
      "New password must be different from current password";
  }

  if (Object.keys(errors).length > 0) {
    return next(createValidationError(errors));
  }

  next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateChangePassword,
};