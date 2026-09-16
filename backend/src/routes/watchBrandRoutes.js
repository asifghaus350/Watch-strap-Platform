const express = require("express");

const {
  getWatchBrands,
  createWatchBrand,
} = require("../controllers/watchBrandController");

const {
  getSeriesByBrand,
  createSeriesForBrand,
} = require("../controllers/watchSeriesController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const validateWatchBrand = require("../validators/watchBrandValidator");
const validateWatchSeries = require("../validators/watchSeriesValidator");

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

// Create watch series for a brand - Admin only
router.post(
  "/:id/series",
  authMiddleware,
  authorizeRoles("admin"),
  validateWatchSeries,
  createSeriesForBrand
);

module.exports = router;