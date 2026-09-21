const validateLugWidth = (req, res, next) => {
  const { value, unit, label } = req.body;

  const errors = {};

  if (value === undefined || value === null || value === "") {
    errors.value = "Lug width value is required";
  } else if (typeof value !== "number" || !Number.isFinite(value)) {
    errors.value = "Lug width value must be a valid number";
  } else if (value <= 0) {
    errors.value = "Lug width value must be greater than 0";
  }

  if (unit !== undefined && unit !== null) {
    if (typeof unit !== "string" || !unit.trim()) {
      errors.unit = "Lug width unit must be a valid string";
    }
  }

  if (!label || typeof label !== "string" || !label.trim()) {
    errors.label = "Lug width label is required";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.body.value = Number(value);
  req.body.unit = (unit || "mm").trim().toLowerCase();
  req.body.label = label.trim();

  next();
};

module.exports = validateLugWidth;