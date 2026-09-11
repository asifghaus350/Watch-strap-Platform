const express = require("express");

const {
  getSizesByModel,
} = require("../controllers/watchSizeController");

const router = express.Router();

// Get active sizes for a watch model
router.get("/:id/sizes", getSizesByModel);

module.exports = router;