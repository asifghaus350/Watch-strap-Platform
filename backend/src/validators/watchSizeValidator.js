const mongoose = require("mongoose");

const isValidObjectId = (value) => {
  return mongoose.Types.ObjectId.isValid(value);
};

const validateWatchSize = (req, res, next) => {
  const {
    modelId,
    label,
    dimensions,
    lugWidthId,
  } = req.body;

  const errors = {};

  if (!modelId) {
    errors.modelId = "Watch model is required";
  } else if (!isValidObjectId(modelId)) {
    errors.modelId = "Invalid watch model ID";
  }

  if (!label || typeof label !== "string" || !label.trim()) {
    errors.label = "Watch size label is required";
  }

  if (
    dimensions !== undefined &&
    dimensions !== null &&
    typeof dimensions !== "string"
  ) {
    errors.dimensions = "Dimensions must be a string";
  }

  if (lugWidthId && !isValidObjectId(lugWidthId)) {
    errors.lugWidthId = "Invalid lug width ID";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.body.modelId = modelId.trim();
  req.body.label = label.trim();

  if (typeof dimensions === "string") {
    req.body.dimensions = dimensions.trim();
  }

  if (lugWidthId) {
    req.body.lugWidthId = lugWidthId.trim();
  }

  next();
};

module.exports = validateWatchSize;