const Collection = require("../models/Collection");

const createCollection = async (collectionData) => {
  const { name, slug } = collectionData;

  const existingCollection = await Collection.findOne({
    $or: [{ name }, { slug }],
  });

  if (existingCollection) {
    const error = new Error(
      "Collection with the same name or slug already exists."
    );
    error.statusCode = 409;
    throw error;
  }

  return await Collection.create(collectionData);
};

const getCollections = async (filters = {}) => {
  const query = {};

  if (filters.featured !== undefined) {
    query.featured = filters.featured;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  return await Collection.find(query).sort({
    sortOrder: 1,
    createdAt: -1,
  });
};

const getCollectionById = async (collectionId) => {
  const collection = await Collection.findById(collectionId);

  if (!collection) {
    const error = new Error("Collection not found.");
    error.statusCode = 404;
    throw error;
  }

  return collection;
};

const updateCollection = async (collectionId, updateData) => {
  const collection = await Collection.findById(collectionId);

  if (!collection) {
    const error = new Error("Collection not found.");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.name || updateData.slug) {
    const duplicateQuery = {
      _id: { $ne: collectionId },
      $or: [],
    };

    if (updateData.name) {
      duplicateQuery.$or.push({ name: updateData.name });
    }

    if (updateData.slug) {
      duplicateQuery.$or.push({ slug: updateData.slug });
    }

    const duplicateCollection = await Collection.findOne(duplicateQuery);

    if (duplicateCollection) {
      const error = new Error(
        "Another collection with the same name or slug already exists."
      );
      error.statusCode = 409;
      throw error;
    }
  }

  Object.assign(collection, updateData);

  return await collection.save();
};

const deactivateCollection = async (collectionId) => {
  const collection = await Collection.findById(collectionId);

  if (!collection) {
    const error = new Error("Collection not found.");
    error.statusCode = 404;
    throw error;
  }

  collection.isActive = false;

  return await collection.save();
};

module.exports = {
  createCollection,
  getCollections,
  getCollectionById,
  updateCollection,
  deactivateCollection,
};