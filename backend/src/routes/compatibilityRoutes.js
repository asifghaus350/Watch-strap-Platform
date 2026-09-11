const express = require("express");

const {
  createCompatibilityMapping,
  getCompatibilityMappings,
  deleteCompatibilityMapping,
} = require("../controllers/compatibilityController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const validateCompatibilityMapping = require("../validators/compatibilityValidator");

const router = express.Router();

// Get active compatibility mappings
router.get("/", getCompatibilityMappings);

// Create compatibility mapping - Admin only
router.post(
  "/",
  authMiddleware,
  authorizeRoles("admin"),
  validateCompatibilityMapping,
  createCompatibilityMapping
);

// Deactivate compatibility mapping - Admin only
router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles("admin"),
  deleteCompatibilityMapping
);

module.exports = router;