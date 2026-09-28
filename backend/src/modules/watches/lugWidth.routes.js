const express = require("express");

const lugWidthController = require("./lugWidth.controller");
const { createLugWidthRules } = require("./lugWidth.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// GET /api/lug-widths — active lug widths, narrowest first
router.get("/", lugWidthController.getLugWidths);

// POST /api/lug-widths (admin)
router.post("/", adminOnly, validate(createLugWidthRules), lugWidthController.createLugWidth);

module.exports = router;
