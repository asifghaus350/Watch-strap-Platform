const express = require("express");

const categoryController = require("../controllers/categoryController");
const categoryValidator = require("../validators/categoryValidator");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/",
  categoryValidator,
  validateRequest,
  categoryController.createCategory
);

router.get(
  "/",
  categoryController.getCategories
);

router.get(
  "/:id",
  categoryController.getCategoryById
);

router.put(
  "/:id",
  categoryValidator,
  validateRequest,
  categoryController.updateCategory
);

router.patch(
  "/:id/deactivate",
  categoryController.deactivateCategory
);

module.exports = router;