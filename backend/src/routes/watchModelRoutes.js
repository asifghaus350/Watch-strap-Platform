const express = require("express");

const {
  getWatchModels,
  createWatchModel,
} = require("../controllers/watchModelController");

const {
  getSizesByModel,
  createSizeForModel,
} = require("../controllers/watchSizeController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const validateWatchModel = require("../validators/watchModelValidator");
const validateWatchSize = require("../validators/watchSizeValidator");

const router = express.Router();

// Get all active watch models
// Optional filter: ?seriesId=<WATCH_SERIES_ID>
router.get("/", getWatchModels);

// Create watch model - Admin only
router.post(
  "/",
  authMiddleware,
  authorizeRoles("admin"),
  validateWatchModel,
  createWatchModel
);

// Get active sizes for a watch model
router.get("/:id/sizes", getSizesByModel);

// Create watch size for a model - Admin only
router.post(
  "/:id/sizes",
  authMiddleware,
  authorizeRoles("admin"),
  validateWatchSize,
  createSizeForModel
);

module.exports = router;