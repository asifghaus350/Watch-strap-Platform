const Product = require("../models/Product");
const Category = require("../models/Category");
const Collection = require("../models/Collection");
const Material = require("../models/Material");

const validateReferences = async (productData) => {
  const { categoryIds, collectionIds, materialId } = productData;

  if (categoryIds && categoryIds.length > 0) {
    const categoryCount = await Category.countDocuments({
      _id: { $in: categoryIds },
    });

    if (categoryCount !== categoryIds.length) {
      const error = new Error(
        "One or more provided category IDs are invalid."
      );
      error.statusCode = 400;
      throw error;
    }
  }

  if (collectionIds && collectionIds.length > 0) {
    const collectionCount = await Collection.countDocuments({
      _id: { $in: collectionIds },
    });

    if (collectionCount !== collectionIds.length) {
      const error = new Error(
        "One or more provided collection IDs are invalid."
      );
      error.statusCode = 400;
      throw error;
    }
  }

  if (materialId) {
    const materialExists = await Material.exists({
      _id: materialId,
    });

    if (!materialExists) {
      const error = new Error("Provided material ID is invalid.");
      error.statusCode = 400;
      throw error;
    }
  }
};

const createProduct = async (productData) => {
  const { name, slug } = productData;

  const existingProduct = await Product.findOne({
    $or: [{ name }, { slug }],
  });

  if (existingProduct) {
    const error = new Error(
      "Product with the same name or slug already exists."
    );
    error.statusCode = 409;
    throw error;
  }

  await validateReferences(productData);

  return await Product.create(productData);
};

const getProducts = async (filters = {}) => {
  const query = {};

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  if (filters.categoryId) {
    query.categoryIds = filters.categoryId;
  }

  if (filters.collectionId) {
    query.collectionIds = filters.collectionId;
  }

  if (filters.materialId) {
    query.materialId = filters.materialId;
  }

  if (filters.strapType) {
    query.strapType = filters.strapType;
  }

  if (filters.isFeatured !== undefined) {
    query.isFeatured = filters.isFeatured;
  }

  if (filters.isNew !== undefined) {
    query.isNew = filters.isNew;
  }

  if (filters.isBestSeller !== undefined) {
    query.isBestSeller = filters.isBestSeller;
  }

  if (filters.isSale !== undefined) {
    query.isSale = filters.isSale;
  }

  return await Product.find(query)
    .populate("categoryIds", "name slug type")
    .populate("collectionIds", "name slug")
    .populate("materialId", "name slug")
    .sort({
      createdAt: -1,
    });
};

const getProductById = async (productId) => {
  const product = await Product.findById(productId)
    .populate("categoryIds", "name slug type")
    .populate("collectionIds", "name slug")
    .populate("materialId", "name slug");

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  return product;
};

const getProductBySlug = async (slug) => {
  const product = await Product.findOne({ slug })
    .populate("categoryIds", "name slug type")
    .populate("collectionIds", "name slug")
    .populate("materialId", "name slug");

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  return product;
};

const updateProduct = async (productId, updateData) => {
  const product = await Product.findById(productId);

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.name || updateData.slug) {
    const duplicateQuery = {
      _id: { $ne: productId },
      $or: [],
    };

    if (updateData.name) {
      duplicateQuery.$or.push({ name: updateData.name });
    }

    if (updateData.slug) {
      duplicateQuery.$or.push({ slug: updateData.slug });
    }

    const duplicateProduct = await Product.findOne(duplicateQuery);

    if (duplicateProduct) {
      const error = new Error(
        "Another product with the same name or slug already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  await validateReferences(updateData);

  Object.assign(product, updateData);

  return await product.save();
};

const deactivateProduct = async (productId) => {
  const product = await Product.findById(productId);

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  product.isActive = false;

  return await product.save();
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  getProductBySlug,
  updateProduct,
  deactivateProduct,
};