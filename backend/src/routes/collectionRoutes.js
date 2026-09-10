const express = require("express");

const collectionController = require("../controllers/collectionController");
const collectionValidator = require("../validators/collectionValidator");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/",
  collectionValidator,
  validateRequest,
  collectionController.createCollection
);

router.get(
  "/",
  collectionController.getCollections
);

router.get(
  "/:id",
  collectionController.getCollectionById
);

router.put(
  "/:id",
  collectionValidator,
  validateRequest,
  collectionController.updateCollection
);

router.patch(
  "/:id/deactivate",
  collectionController.deactivateCollection
);

module.exports = router;