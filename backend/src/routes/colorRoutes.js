const express = require("express");

const colorController = require("../controllers/colorController");
const colorValidator = require("../validators/colorValidator");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/",
  colorValidator,
  validateRequest,
  colorController.createColor
);

router.get(
  "/",
  colorController.getColors
);

router.get(
  "/:id",
  colorController.getColorById
);

router.put(
  "/:id",
  colorValidator,
  validateRequest,
  colorController.updateColor
);

router.patch(
  "/:id/deactivate",
  colorController.deactivateColor
);

module.exports = router;