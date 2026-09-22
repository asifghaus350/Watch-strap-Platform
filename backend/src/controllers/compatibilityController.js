const compatibilityService = require("../services/compatibilityService");

const createCompatibilityMapping = async (req, res, next) => {
  try {
    const mapping =
      await compatibilityService.createCompatibilityMapping(
        req.body
      );

    return res.status(201).json({
      success: true,
      message: "Compatibility mapping created successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

const getCompatibilityMappingById = async (
  req,
  res,
  next
) => {
  try {
    const mapping =
      await compatibilityService.getCompatibilityMappingById(
        req.params.id
      );

    return res.status(200).json({
      success: true,
      message: "Compatibility mapping retrieved successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

const listCompatibilityMappings = async (
  req,
  res,
  next
) => {
  try {
    const {
      variantId,
      watchBrandId,
      watchSeriesId,
      watchModelId,
      watchSizeId,
      lugWidthId,
      isActive,
      page = 1,
      limit = 20,
    } = req.query;

    const result =
      await compatibilityService.listCompatibilityMappings({
        variantId,
        watchBrandId,
        watchSeriesId,
        watchModelId,
        watchSizeId,
        lugWidthId,
        isActive:
          isActive === undefined
            ? undefined
            : isActive === "true",
        page: Number(page),
        limit: Number(limit),
      });

    return res.status(200).json({
      success: true,
      message: "Compatibility mappings retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateCompatibilityMapping = async (
  req,
  res,
  next
) => {
  try {
    const mapping =
      await compatibilityService.updateCompatibilityMapping(
        req.params.id,
        req.body
      );

    return res.status(200).json({
      success: true,
      message: "Compatibility mapping updated successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

const deactivateCompatibilityMapping = async (
  req,
  res,
  next
) => {
  try {
    const mapping =
      await compatibilityService.deactivateCompatibilityMapping(
        req.params.id
      );

    return res.status(200).json({
      success: true,
      message:
        "Compatibility mapping deactivated successfully",
      data: mapping,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCompatibilityMapping,
  getCompatibilityMappingById,
  listCompatibilityMappings,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
};