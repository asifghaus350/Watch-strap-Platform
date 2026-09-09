const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const materialController = require("../controllers/materialController");
const materialValidator = require("../validators/materialValidator");

const router = express.Router();

router.post(
  "/",
  materialValidator,
  materialController.createMaterial
);

router.get(
  "/",
  materialController.getMaterials
);

router.get(
  "/:id",
  materialController.getMaterialById
);

router.put(
  "/:id",
  materialValidator,
  materialController.updateMaterial
);

router.patch(
  "/:id/deactivate",
  materialController.deactivateMaterial
);

router.post("/", materialValidator, validateRequest, materialController.createMaterial);

router.put(
  "/:id",
  materialValidator,
  validateRequest,
  materialController.updateMaterial
);

module.exports = router;