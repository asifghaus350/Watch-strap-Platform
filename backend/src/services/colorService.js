const Color = require("../models/Color");

const createColor = async (colorData) => {
  const { name, slug } = colorData;

  const existingColor = await Color.findOne({
    $or: [{ name }, { slug }],
  });

  if (existingColor) {
    const error = new Error(
      "Color with the same name or slug already exists."
    );
    error.statusCode = 409;
    throw error;
  }

  return await Color.create(colorData);
};

const getColors = async (filters = {}) => {
  const query = {};

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  return await Color.find(query).sort({
    sortOrder: 1,
    createdAt: -1,
  });
};

const getColorById = async (colorId) => {
  const color = await Color.findById(colorId);

  if (!color) {
    const error = new Error("Color not found.");
    error.statusCode = 404;
    throw error;
  }

  return color;
};

const updateColor = async (colorId, updateData) => {
  const color = await Color.findById(colorId);

  if (!color) {
    const error = new Error("Color not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.name || updateData.slug) {
    const duplicateQuery = {
      _id: { $ne: colorId },
      $or: [],
    };

    if (updateData.name) {
      duplicateQuery.$or.push({ name: updateData.name });
    }

    if (updateData.slug) {
      duplicateQuery.$or.push({ slug: updateData.slug });
    }

    const duplicateColor = await Color.findOne(duplicateQuery);

    if (duplicateColor) {
      const error = new Error(
        "Another color with the same name or slug already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  Object.assign(color, updateData);

  return await color.save();
};

const deactivateColor = async (colorId) => {
  const color = await Color.findById(colorId);

  if (!color) {
    const error = new Error("Color not found.");
    error.statusCode = 404;
    throw error;
  }

  color.isActive = false;

  return await color.save();
};

module.exports = {
  createColor,
  getColors,
  getColorById,
  updateColor,
  deactivateColor,
};