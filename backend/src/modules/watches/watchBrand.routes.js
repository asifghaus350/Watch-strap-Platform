const express = require("express");

const watchBrandController = require("./watchBrand.controller");
const watchSeriesController = require("./watchSeries.controller");
const { crud } = require("./watchBrand.service");
const { createWatchBrandRules } = require("./watchBrand.validator");
const { brandIdRules, createWatchSeriesRules } = require("./watchSeries.validator");
const validate = require("../../middleware/validate");
const { staffOnly, optionalAuth } = require("../../middleware/auth");

const router = express.Router();

// GET /api/watch-brands — active brands (admin: ?includeInactive=true)
router.get("/", optionalAuth, watchBrandController.getWatchBrands);

// POST /api/watch-brands (admin)
router.post("/", staffOnly("catalog"), validate(createWatchBrandRules), watchBrandController.createWatchBrand);

// GET /api/watch-brands/:id/series — series of a brand
router.get(
  "/:id/series",
  optionalAuth,
  validate(brandIdRules),
  watchSeriesController.getSeriesByBrand
);

// POST /api/watch-brands/:id/series (admin)
router.post(
  "/:id/series",
  staffOnly("catalog"),
  validate(createWatchSeriesRules),
  watchSeriesController.createSeriesForBrand
);

// GET /:id · PUT /:id (admin, partial) · PATCH /:id/status (admin)
crud.mount(router);

module.exports = router;
