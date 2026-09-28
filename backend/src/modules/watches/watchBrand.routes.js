const express = require("express");

const watchBrandController = require("./watchBrand.controller");
const watchSeriesController = require("./watchSeries.controller");
const { createWatchBrandRules } = require("./watchBrand.validator");
const { brandIdRules, createWatchSeriesRules } = require("./watchSeries.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// GET /api/watch-brands — active brands
router.get("/", watchBrandController.getWatchBrands);

// POST /api/watch-brands (admin)
router.post("/", adminOnly, validate(createWatchBrandRules), watchBrandController.createWatchBrand);

// GET /api/watch-brands/:id/series — active series of a brand
router.get("/:id/series", validate(brandIdRules), watchSeriesController.getSeriesByBrand);

// POST /api/watch-brands/:id/series (admin)
router.post(
  "/:id/series",
  adminOnly,
  validate(createWatchSeriesRules),
  watchSeriesController.createSeriesForBrand
);

module.exports = router;
