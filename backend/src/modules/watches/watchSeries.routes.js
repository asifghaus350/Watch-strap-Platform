const express = require("express");

const watchModelController = require("./watchModel.controller");
const { crud } = require("./watchSeries.service");
const { seriesIdRules } = require("./watchSeries.validator");
const validate = require("../../middleware/validate");
const { optionalAuth } = require("../../middleware/auth");

// Series are created under their brand: POST /api/watch-brands/:id/series
const router = express.Router();

// GET /api/watch-series/:id/models — models of a series (Find My Strap step 3)
router.get(
  "/:id/models",
  optionalAuth,
  validate(seriesIdRules),
  watchModelController.getModelsBySeries
);

// GET /:id · PUT /:id (admin, partial; brandId moves it) · PATCH /:id/status (admin)
crud.mount(router);

module.exports = router;
