const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const productController = require("../controllers/productController");
const productValidator = require("../validators/productValidator");

const router = express.Router();

router.post(
  "/",
  productValidator,
  productController.createProduct
);

router.get(
  "/",
  productController.getProducts
);

router.get(
  "/slug/:slug",
  productController.getProductBySlug
);

router.get(
  "/:id",
  productController.getProductById
);

router.put(
  "/:id",
  productValidator,
  productController.updateProduct
);

router.patch(
  "/:id/deactivate",
  productController.deactivateProduct
);

router.post("/", productValidator, validateRequest, productController.createProduct);

router.put(
  "/:id",
  productValidator,
  validateRequest,
  productController.updateProduct
);

module.exports = router;