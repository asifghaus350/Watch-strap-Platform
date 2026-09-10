const express = require("express");

const productVariantController = require("../controllers/productVariantController");
const productVariantValidator = require("../validators/productVariantValidator");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/",
  productVariantValidator,
  validateRequest,
  productVariantController.createProductVariant
);

router.get(
  "/",
  productVariantController.getProductVariants
);

router.get(
  "/sku/:sku",
  productVariantController.getProductVariantBySku
);

router.get(
  "/:id",
  productVariantController.getProductVariantById
);

router.put(
  "/:id",
  productVariantValidator,
  validateRequest,
  productVariantController.updateProductVariant
);

router.patch(
  "/:id/deactivate",
  productVariantController.deactivateProductVariant
);

module.exports = router;