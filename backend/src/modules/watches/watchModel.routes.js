const express = require("express");

const watchModelController = require("./watchModel.controller");
const watchSizeController = require("./watchSize.controller");
const { crud } = require("./watchModel.service");
const { listWatchModelRules, createWatchModelRules } = require("./watchModel.validator");
const { modelIdRules, createWatchSizeRules } = require("./watchSize.validator");
const validate = require("../../middleware/validate");
const { staffOnly, optionalAuth } = require("../../middleware/auth");

const router = express.Router();

// GET /api/watch-models?seriesId= — active models (admin: ?includeInactive=true)
router.get(
  "/",
  optionalAuth,
  validate(listWatchModelRules),
  watchModelController.getWatchModels
);

// POST /api/watch-models (admin)
router.post("/", staffOnly("catalog"), validate(createWatchModelRules), watchModelController.createWatchModel);

// GET /api/watch-models/:id/sizes — sizes of a model
router.get("/:id/sizes", optionalAuth, validate(modelIdRules), watchSizeController.getSizesByModel);

// POST /api/watch-models/:id/sizes (admin)
router.post(
  "/:id/sizes",
  staffOnly("catalog"),
  validate(createWatchSizeRules),
  watchSizeController.createSizeForModel
);

// GET /:id · PUT /:id (admin, partial; seriesId moves it) · PATCH /:id/status (admin)
crud.mount(router);

module.exports = router;
