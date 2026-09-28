const LugWidth = require("../../models/LugWidth");
const AppError = require("../../errors/AppError");

const getLugWidths = async () => {
  return LugWidth.find({ isActive: true }).sort({ value: 1 }).lean();
};

const createLugWidth = async ({ value, unit, label }) => {
  if (await LugWidth.exists({ value, unit })) {
    throw new AppError("Lug width with this value and unit already exists", 409);
  }

  return LugWidth.create({ value, unit, label });
};

module.exports = {
  getLugWidths,
  createLugWidth,
};
