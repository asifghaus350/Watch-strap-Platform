const validateRequest = require("../middleware/validateRequest");
const express = require("express");

const productVariantController = require("../controllers/productVariantController");
const productVariantValidator = require("../validators/productVariantValidator");

const router = express.Router();

router.post(
  "/",
  productVariantValidator,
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
  productVariantController.updateProductVariant
);

router.patch(
  "/:id/deactivate",
  productVariantController.deactivateProductVariant
);

router.post(
  "/",
  productVariantValidator,
  validateRequest,
  productVariantController.createProductVariant
);

router.put(
  "/:id",
  productVariantValidator,
  validateRequest,
  productVariantController.updateProductVariant
);

module.exports = router;