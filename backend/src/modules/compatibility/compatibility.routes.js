const express = require("express");

const compatibilityController = require("./compatibility.controller");
const {
  createMappingRules,
  updateMappingRules,
  mappingIdRules,
  listMappingRules,
  bulkMappingRules,
  searchRules,
} = require("./compatibility.validator");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");

const router = express.Router();

// GET /api/compatibility/search — public Find My Strap
// ?brand=&series=&model=&size=  or  ?lugWidth=20mm
// &material=&color=&strapType=&minPrice=&maxPrice= (rupees)&inStock=&sort=&page=&limit=
router.get("/search", validate(searchRules), compatibilityController.searchStraps);

// Mapping management is admin-only.
router.use("/mappings", staffOnly("catalog"));

// POST /api/compatibility/mappings/bulk — { mappings: [...] }, duplicates skipped
router.post(
  "/mappings/bulk",
  validate(bulkMappingRules),
  compatibilityController.createMappingsBulk
);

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
