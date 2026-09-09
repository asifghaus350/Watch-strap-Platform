const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const categoryController = require("../controllers/categoryController");
const categoryValidator = require("../validators/categoryValidator");

const router = express.Router();

router.post(
  "/",
  categoryValidator,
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
  categoryController.updateCategory
);

router.patch(
  "/:id/deactivate",
  categoryController.deactivateCategory
);

router.post("/", categoryValidator, validateRequest, categoryController.createCategory);

router.put(
  "/:id",
  categoryValidator,
  validateRequest,
  categoryController.updateCategory
);

module.exports = router;