const express = require("express");

const materialController = require("../controllers/materialController");
const materialValidator = require("../validators/materialValidator");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/",
  materialValidator,
  validateRequest,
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
  validateRequest,
  materialController.updateMaterial
);

router.patch(
  "/:id/deactivate",
  materialController.deactivateMaterial
);

module.exports = router;