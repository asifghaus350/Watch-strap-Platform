const collectionService = require("../services/collectionService");

const createCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.createCollection(req.body);

    return res.status(201).json({
      success: true,
      message: "Collection created successfully.",
      data: collection,
    });
  } catch (error) {
    next(error);
  }
};

const getCollections = async (req, res, next) => {
  try {
    const filters = {};

    if (req.query.featured !== undefined) {
      filters.featured = req.query.featured === "true";
    }

    if (req.query.isActive !== undefined) {
      filters.isActive = req.query.isActive === "true";
    }

    const collections = await collectionService.getCollections(filters);

    return res.status(200).json({
      success: true,
      message: "Collections retrieved successfully.",
      data: collections,
    });
  } catch (error) {
    next(error);
  }
};

const getCollectionById = async (req, res, next) => {
  try {
    const collection = await collectionService.getCollectionById(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Collection retrieved successfully.",
      data: collection,
    });
  } catch (error) {
    next(error);
  }
};

const updateCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.updateCollection(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Collection updated successfully.",
      data: collection,
    });
  } catch (error) {
    next(error);
  }
};

const deactivateCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.deactivateCollection(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Collection deactivated successfully.",
      data: collection,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCollection,
  getCollections,
  getCollectionById,
  updateCollection,
  deactivateCollection,
};