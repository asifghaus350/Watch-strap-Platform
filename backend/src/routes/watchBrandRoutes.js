const express = require("express");

const {
  getWatchBrands,
  createWatchBrand,
} = require("../controllers/watchBrandController");

const {
  getSeriesByBrand,
} = require("../controllers/watchSeriesController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const validateWatchBrand = require("../validators/watchBrandValidator");

const router = express.Router();

// Get all active watch brands
router.get("/", getWatchBrands);

// Get active series for a watch brand
router.get("/:id/series", getSeriesByBrand);

// Create watch brand - Admin only
router.post(
  "/",
  authMiddleware,
  authorizeRoles("admin"),
  validateWatchBrand,
  createWatchBrand
);

module.exports = router;