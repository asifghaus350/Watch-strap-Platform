const express = require("express");

const compatibilityController = require("./compatibility.controller");
const {
  createMappingRules,
  updateMappingRules,
  mappingIdRules,
  listMappingRules,
} = require("./compatibility.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");

const router = express.Router();

// Mapping management is admin-only. The public Find My Strap search
// endpoint arrives in M1.
router.use("/mappings", adminOnly);

// GET /api/compatibility/mappings?variantId=&watchBrandId=&...&page=&limit=
router.get("/mappings", validate(listMappingRules), compatibilityController.listCompatibilityMappings);

// POST /api/compatibility/mappings
router.post("/mappings", validate(createMappingRules), compatibilityController.createCompatibilityMapping);

// GET /api/compatibility/mappings/:id
router.get("/mappings/:id", validate(mappingIdRules), compatibilityController.getCompatibilityMappingById);

// PUT /api/compatibility/mappings/:id (partial body)
router.put("/mappings/:id", validate(updateMappingRules), compatibilityController.updateCompatibilityMapping);

// DELETE /api/compatibility/mappings/:id — deactivates, never hard-deletes
router.delete(
  "/mappings/:id",
  validate(mappingIdRules),
  compatibilityController.deactivateCompatibilityMapping
);

module.exports = router;
