const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const collectionController = require("../controllers/collectionController");
const collectionValidator = require("../validators/collectionValidator");

const router = express.Router();

router.post(
  "/",
  collectionValidator,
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
  collectionController.updateCollection
);

router.patch(
  "/:id/deactivate",
  collectionController.deactivateCollection
);

router.post("/", collectionValidator, validateRequest, collectionController.createCollection);

router.put(
  "/:id",
  collectionValidator,
  validateRequest,
  collectionController.updateCollection
);

module.exports = router;