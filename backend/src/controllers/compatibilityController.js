const compatibilityService = require("../services/compatibilityService");

const createCompatibilityMapping = async (req, res, next) => {
  try {
    const mapping =
      await compatibilityService.createCompatibilityMapping(req.body);

    res.status(201).json({
      success: true,
      message: "Compatibility mapping created successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

const getCompatibilityMappings = async (req, res, next) => {
  try {
    const mappings =
      await compatibilityService.getCompatibilityMappings(req.query);

    res.status(200).json({
      success: true,
      data: mappings,
    });
  } catch (error) {
    next(error);
  }
};

const deleteCompatibilityMapping = async (req, res, next) => {
  try {
    const { id } = req.params;

    const mapping =
      await compatibilityService.deactivateCompatibilityMapping(id);

    res.status(200).json({
      success: true,
      message: "Compatibility mapping deactivated successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCompatibilityMapping,
  getCompatibilityMappings,
  deleteCompatibilityMapping,
};