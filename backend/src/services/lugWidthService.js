const LugWidth = require("../models/LugWidth");

const getLugWidths = async () => {
  return LugWidth.find({
    isActive: true,
  })
    .sort({ value: 1 })
    .lean();
};

const createLugWidth = async (lugWidthData) => {
  const {
    value,
    unit,
    label,
  } = lugWidthData;

  const existingLugWidth = await LugWidth.findOne({
    value,
    unit,
  });

  if (existingLugWidth) {
    const error = new Error(
      "Lug width with this value and unit already exists"
    );
    error.statusCode = 409;
    throw error;
  }

  return LugWidth.create({
    value,
    unit,
    label,
  });
};

module.exports = {
  getLugWidths,
  createLugWidth,
};