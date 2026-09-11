const mongoose = require("mongoose");

const isValidObjectId = (value) => {
  return mongoose.Types.ObjectId.isValid(value);
};

const validateCompatibilityMapping = (req, res, next) => {
  const {
    variantId,
    watchBrandId,
    watchSeriesId,
    watchModelId,
    watchSizeId,
    lugWidthId,
  } = req.body;

  const errors = {};

  if (!variantId) {
    errors.variantId = "Product variant is required";
  } else if (!isValidObjectId(variantId)) {
    errors.variantId = "Invalid product variant ID";
  }

  if (!watchBrandId) {
    errors.watchBrandId = "Watch brand is required";
  } else if (!isValidObjectId(watchBrandId)) {
    errors.watchBrandId = "Invalid watch brand ID";
  }

  if (!lugWidthId) {
    errors.lugWidthId = "Lug width is required";
  } else if (!isValidObjectId(lugWidthId)) {
    errors.lugWidthId = "Invalid lug width ID";
  }

  if (watchSeriesId && !isValidObjectId(watchSeriesId)) {
    errors.watchSeriesId = "Invalid watch series ID";
  }

  if (watchModelId && !isValidObjectId(watchModelId)) {
    errors.watchModelId = "Invalid watch model ID";
  }

  if (watchSizeId && !isValidObjectId(watchSizeId)) {
    errors.watchSizeId = "Invalid watch size ID";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  next();
};

module.exports = validateCompatibilityMapping;