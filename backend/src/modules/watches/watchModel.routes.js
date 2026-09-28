const express = require("express");

const watchModelController = require("./watchModel.controller");
const watchSizeController = require("./watchSize.controller");
const { listWatchModelRules, createWatchModelRules } = require("./watchModel.validator");
const { modelIdRules, createWatchSizeRules } = require("./watchSize.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// GET /api/watch-models?seriesId= — active models
router.get("/", validate(listWatchModelRules), watchModelController.getWatchModels);

// POST /api/watch-models (admin)
router.post("/", adminOnly, validate(createWatchModelRules), watchModelController.createWatchModel);

// GET /api/watch-models/:id/sizes — active sizes of a model
router.get("/:id/sizes", validate(modelIdRules), watchSizeController.getSizesByModel);

// POST /api/watch-models/:id/sizes (admin)
router.post(
  "/:id/sizes",
  adminOnly,
  validate(createWatchSizeRules),
  watchSizeController.createSizeForModel
);

module.exports = router;
