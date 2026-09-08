const Category = require("../models/Category");
const createCategory = async (categoryData) => {
  const { name, slug } = categoryData;

  const existingCategory = await Category.findOne({
    $or: [{ name }, { slug }],
  });

  if (existingCategory) {
    const error = new Error("Category with the same name or slug already exists.");
    error.statusCode = 409;
    throw error;
  }

  return await Category.create(categoryData);
};

const getCategories = async (filters = {}) => {
  const query = {};

  if (filters.type) {
    query.type = filters.type;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  return await Category.find(query).sort({
    sortOrder: 1,
    createdAt: -1,
  });
};

const getCategoryById = async (categoryId) => {
  const category = await Category.findById(categoryId);

  if (!category) {
    const error = new Error("Category not found.");
    error.statusCode = 404;
    throw error;
  }

  return category;
};

const updateCategory = async (categoryId, updateData) => {
  const category = await Category.findById(categoryId);

  if (!category) {
    const error = new Error("Category not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.name || updateData.slug) {
    const duplicateQuery = {
      _id: { $ne: categoryId },
      $or: [],
    };

    if (updateData.name) {
      duplicateQuery.$or.push({ name: updateData.name });
    }

    if (updateData.slug) {
      duplicateQuery.$or.push({ slug: updateData.slug });
    }

    const duplicateCategory = await Category.findOne(duplicateQuery);

    if (duplicateCategory) {
      const error = new Error(
        "Another category with the same name or slug already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  Object.assign(category, updateData);

  return await category.save();
};

const deactivateCategory = async (categoryId) => {
  const category = await Category.findById(categoryId);

  if (!category) {
    const error = new Error("Category not found.");
    error.statusCode = 404;
    throw error;
  }

  category.isActive = false;

  return await category.save();
};

module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deactivateCategory,
};