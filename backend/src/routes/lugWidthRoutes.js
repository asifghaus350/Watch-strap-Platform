const express = require("express");

const {
  getLugWidths,
  createLugWidth,
} = require("../controllers/lugWidthController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const validateLugWidth = require("../validators/lugWidthValidator");

const router = express.Router();

// Get all active lug widths
router.get("/", getLugWidths);

// Create lug width - Admin only
router.post(
  "/",
  authMiddleware,
  authorizeRoles("admin"),
  validateLugWidth,
  createLugWidth
);

module.exports = router;