const express = require("express");

const lugWidthController = require("./lugWidth.controller");
const { crud } = require("./lugWidth.service");
const { createLugWidthRules } = require("./lugWidth.validator");
const validate = require("../../middleware/validate");
const { staffOnly, optionalAuth } = require("../../middleware/auth");

const router = express.Router();

// GET /api/lug-widths — active lug widths, narrowest first (admin: ?includeInactive=true)
router.get("/", optionalAuth, lugWidthController.getLugWidths);

// POST /api/lug-widths (admin)
router.post("/", staffOnly("catalog"), validate(createLugWidthRules), lugWidthController.createLugWidth);

// GET /:id · PUT /:id (admin, partial) · PATCH /:id/status (admin)
crud.mount(router);

module.exports = router;
