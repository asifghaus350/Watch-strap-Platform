const Material = require("../models/Material");

const createMaterial = async (materialData) => {
  const { name, slug } = materialData;

  const existingMaterial = await Material.findOne({
    $or: [{ name }, { slug }],
  });

  if (existingMaterial) {
    const error = new Error(
      "Material with the same name or slug already exists."
    );
    error.statusCode = 409;
    throw error;
  }

  return await Material.create(materialData);
};

const getMaterials = async (filters = {}) => {
  const query = {};

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  return await Material.find(query).sort({
    sortOrder: 1,
    createdAt: -1,
  });
};

const getMaterialById = async (materialId) => {
  const material = await Material.findById(materialId);

  if (!material) {
    const error = new Error("Material not found.");
    error.statusCode = 404;
    throw error;
  }

  return material;
};

const updateMaterial = async (materialId, updateData) => {
  const material = await Material.findById(materialId);

  if (!material) {
    const error = new Error("Material not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.name || updateData.slug) {
    const duplicateQuery = {
      _id: { $ne: materialId },
      $or: [],
    };

    if (updateData.name) {
      duplicateQuery.$or.push({ name: updateData.name });
    }

    if (updateData.slug) {
      duplicateQuery.$or.push({ slug: updateData.slug });
    }

    const duplicateMaterial = await Material.findOne(duplicateQuery);

    if (duplicateMaterial) {
      const error = new Error(
        "Another material with the same name or slug already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  Object.assign(material, updateData);

  return await material.save();
};

const deactivateMaterial = async (materialId) => {
  const material = await Material.findById(materialId);

  if (!material) {
    const error = new Error("Material not found.");
    error.statusCode = 404;
    throw error;
  }

  material.isActive = false;

  return await material.save();
};

module.exports = {
  createMaterial,
  getMaterials,
  getMaterialById,
  updateMaterial,
  deactivateMaterial,
};