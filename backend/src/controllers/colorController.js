const colorService = require("../services/colorService");

const createColor = async (req, res, next) => {
  try {
    const color = await colorService.createColor(req.body);

    return res.status(201).json({
      success: true,
      message: "Color created successfully.",
      data: color,
    });
  } catch (error) {
    next(error);
  }
};

const getColors = async (req, res, next) => {
  try {
    const filters = {};

    if (req.query.isActive !== undefined) {
      filters.isActive = req.query.isActive === "true";
    }

    const colors = await colorService.getColors(filters);

    return res.status(200).json({
      success: true,
      message: "Colors retrieved successfully.",
      data: colors,
    });
  } catch (error) {
    next(error);
  }
};

const getColorById = async (req, res, next) => {
  try {
    const color = await colorService.getColorById(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Color retrieved successfully.",
      data: color,
    });
  } catch (error) {
    next(error);
  }
};

const updateColor = async (req, res, next) => {
  try {
    const color = await colorService.updateColor(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Color updated successfully.",
      data: color,
    });
  } catch (error) {
    next(error);
  }
};

const deactivateColor = async (req, res, next) => {
  try {
    const color = await colorService.deactivateColor(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Color deactivated successfully.",
      data: color,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createColor,
  getColors,
  getColorById,
  updateColor,
  deactivateColor,
};