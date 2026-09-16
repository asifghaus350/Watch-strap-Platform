const validateWatchSeries = (req, res, next) => {
  const { name, slug } = req.body;
  const errors = {};

  if (!name || typeof name !== "string" || !name.trim()) {
    errors.name = "Watch series name is required";
  }

  if (!slug || typeof slug !== "string" || !slug.trim()) {
    errors.slug = "Watch series slug is required";
  }

  if (slug && typeof slug === "string") {
    const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

    if (!slugPattern.test(slug.trim().toLowerCase())) {
      errors.slug =
        "Slug must contain only lowercase letters, numbers, and hyphens";
    }
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.body.name = name.trim();
  req.body.slug = slug.trim().toLowerCase();

  next();
};

module.exports = validateWatchSeries;