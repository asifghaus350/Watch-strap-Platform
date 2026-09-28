const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");
const createWatchCrud = require("./watchCrud");
const { updateLugWidthRules } = require("./lugWidth.validator");

const getLugWidths = async ({ includeInactive = false } = {}) => {
  const query = includeInactive ? {} : { isActive: true };
  return LugWidth.find(query).sort({ value: 1 }).lean();
};

const createLugWidth = async ({ value, unit = "mm", label, image }) => {
  if (await LugWidth.exists({ value, unit })) {
    throw new AppError("Lug width with this value and unit already exists", 409);
  }

  return LugWidth.create({ value, unit, label, image: image || null });
};

// GET /api/lug-widths/:id, PUT /:id, PATCH /:id/status
const crud = createWatchCrud({
  Model: LugWidth,
  label: "Lug width",
  uniqueKey: ["value", "unit"],
  updateRules: updateLugWidthRules,
});

module.exports = {
  crud,
  getLugWidths,
  createLugWidth,
};
