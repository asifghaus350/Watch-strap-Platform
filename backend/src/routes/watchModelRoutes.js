const express = require("express");

const {
  getWatchModels,
  createWatchModel,
} = require("../controllers/watchModelController");

const {
  getSizesByModel,
} = require("../controllers/watchSizeController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const validateWatchModel = require("../validators/watchModelValidator");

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

module.exports = router;