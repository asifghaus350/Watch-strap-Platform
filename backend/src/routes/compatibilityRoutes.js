const express = require("express");

const {
  createCompatibilityMapping,
  getCompatibilityMappingById,
  listCompatibilityMappings,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
} = require("../controllers/compatibilityController");

const {
  createCompatibilityMappingValidator,
  updateCompatibilityMappingValidator,
  compatibilityMappingIdValidator,
} = require("../validators/compatibilityValidator");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const router = express.Router();

/**
 * Create compatibility mapping
 * POST /api/compatibility/mappings
 * Admin only
 */
router.post(
  "/mappings",
  authMiddleware,
  roleMiddleware("admin"),
  createCompatibilityMappingValidator,
  createCompatibilityMapping
);

/**
 * List compatibility mappings
 * GET /api/compatibility/mappings
 * Admin only
 */
router.get(
  "/mappings",
  authMiddleware,
  roleMiddleware("admin"),
  listCompatibilityMappings
);

/**
 * Get compatibility mapping by ID
 * GET /api/compatibility/mappings/:id
 * Admin only
 */
router.get(
  "/mappings/:id",
  authMiddleware,
  roleMiddleware("admin"),
  compatibilityMappingIdValidator,
  getCompatibilityMappingById
);

/**
 * Update compatibility mapping
 * PUT /api/compatibility/mappings/:id
 * Admin only
 */
router.put(
  "/mappings/:id",
  authMiddleware,
  roleMiddleware("admin"),
  compatibilityMappingIdValidator,
  updateCompatibilityMappingValidator,
  updateCompatibilityMapping
);

/**
 * Deactivate compatibility mapping
 * DELETE /api/compatibility/mappings/:id
 * Admin only
 */
router.delete(
  "/mappings/:id",
  authMiddleware,
  roleMiddleware("admin"),
  compatibilityMappingIdValidator,
  deactivateCompatibilityMapping
);

module.exports = router;