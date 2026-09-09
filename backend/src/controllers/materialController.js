const materialService = require("../services/materialService");

const createMaterial = async (req, res, next) => {
  try {
    const material = await materialService.createMaterial(req.body);

    return res.status(201).json({
      success: true,
      message: "Material created successfully.",
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

const getMaterials = async (req, res, next) => {
  try {
    const filters = {};

    if (req.query.isActive !== undefined) {
      filters.isActive = req.query.isActive === "true";
    }

    const materials = await materialService.getMaterials(filters);

    return res.status(200).json({
      success: true,
      message: "Materials retrieved successfully.",
      data: materials,
    });
  } catch (error) {
    next(error);
  }
};

const getMaterialById = async (req, res, next) => {
  try {
    const material = await materialService.getMaterialById(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Material retrieved successfully.",
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

const updateMaterial = async (req, res, next) => {
  try {
    const material = await materialService.updateMaterial(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Material updated successfully.",
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

const deactivateMaterial = async (req, res, next) => {
  try {
    const material = await materialService.deactivateMaterial(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Material deactivated successfully.",
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createMaterial,
  getMaterials,
  getMaterialById,
  updateMaterial,
  deactivateMaterial,
};