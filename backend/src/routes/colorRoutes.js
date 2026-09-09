const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const colorController = require("../controllers/colorController");
const colorValidator = require("../validators/colorValidator");

const router = express.Router();

router.post(
  "/",
  colorValidator,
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
  colorController.updateColor
);

router.patch(
  "/:id/deactivate",
  colorController.deactivateColor
);


router.post("/", colorValidator, validateRequest, colorController.createColor);

router.put(
  "/:id",
  colorValidator,
  validateRequest,
  colorController.updateColor
);
module.exports = router;