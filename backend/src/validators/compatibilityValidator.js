const mongoose = require("mongoose");

const COMPATIBILITY_FIELDS = [
  "variantId",
  "watchBrandId",
  "watchSeriesId",
  "watchModelId",
  "watchSizeId",
  "lugWidthId",
  "isActive",
];

const REQUIRED_CREATE_FIELDS = [
  "variantId",
  "watchBrandId",
  "lugWidthId",
];

const OBJECT_ID_FIELDS = [
  "variantId",
  "watchBrandId",
  "watchSeriesId",
  "watchModelId",
  "watchSizeId",
  "lugWidthId",
];

const isValidObjectId = (value) => {
  return mongoose.Types.ObjectId.isValid(value);
};

const validateRequestBody = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [
      {
        field: "body",
        message: "Request body must be a valid object",
      },
    ];
  }

  return [];
};

const validateAllowedFields = (body) => {
  const errors = [];

  Object.keys(body).forEach((field) => {
    if (!COMPATIBILITY_FIELDS.includes(field)) {
      errors.push({
        field,
        message: `Field '${field}' is not allowed`,
      });
    }
  });

  return errors;
};

const validateRequiredFields = (body) => {
  const errors = [];

  REQUIRED_CREATE_FIELDS.forEach((field) => {
    if (
      body[field] === undefined ||
      body[field] === null ||
      body[field] === ""
    ) {
      errors.push({
        field,
        message: `${field} is required`,
      });
    }
  });

  return errors;
};

const validateObjectIdFields = (body) => {
  const errors = [];

  OBJECT_ID_FIELDS.forEach((field) => {
    if (body[field] === undefined || body[field] === null) {
      return;
    }

    if (body[field] === "") {
      errors.push({
        field,
        message: `${field} cannot be empty`,
      });

      return;
    }

    if (!isValidObjectId(body[field])) {
      errors.push({
        field,
        message: `${field} must be a valid MongoDB ObjectId`,
      });
    }
  });

  return errors;
};

const validateIsActiveField = (body) => {
  const errors = [];

  if (
    body.isActive !== undefined &&
    typeof body.isActive !== "boolean"
  ) {
    errors.push({
      field: "isActive",
      message: "isActive must be a boolean",
    });
  }

  return errors;
};

const validateMappingId = (req) => {
  const errors = [];

  if (!req.params.id) {
    errors.push({
      field: "id",
      message: "Compatibility mapping ID is required",
    });

    return errors;
  }

  if (!isValidObjectId(req.params.id)) {
    errors.push({
      field: "id",
      message:
        "Compatibility mapping ID must be a valid MongoDB ObjectId",
    });
  }

  return errors;
};

const createCompatibilityMappingValidator = (req, res, next) => {
  const body = req.body || {};

  const errors = [
    ...validateRequestBody(req.body),
    ...validateAllowedFields(body),
    ...validateRequiredFields(body),
    ...validateObjectIdFields(body),
    ...validateIsActiveField(body),
  ];

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Compatibility mapping validation failed",
      errors,
    });
  }

  next();
};

const updateCompatibilityMappingValidator = (req, res, next) => {
  const body = req.body || {};

  const errors = [
    ...validateRequestBody(req.body),
    ...validateAllowedFields(body),
    ...validateObjectIdFields(body),
    ...validateIsActiveField(body),
    ...validateMappingId(req),
  ];

  if (Object.keys(body).length === 0) {
    errors.push({
      field: "body",
      message: "At least one field is required for update",
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Compatibility mapping validation failed",
      errors,
    });
  }

  next();
};

const compatibilityMappingIdValidator = (req, res, next) => {
  const errors = validateMappingId(req);

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Compatibility mapping validation failed",
      errors,
    });
  }

  next();
};

module.exports = {
  createCompatibilityMappingValidator,
  updateCompatibilityMappingValidator,
  compatibilityMappingIdValidator,
};