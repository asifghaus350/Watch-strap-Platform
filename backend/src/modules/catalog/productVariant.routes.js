const express = require("express");
const { param } = require("express-validator");

const productVariantController = require("./productVariant.controller");
const compatibilityController = require("../compatibility/compatibility.controller");
const { productVariantRules } = require("./productVariant.validator");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { idParam, statusRules } = require("../../utils/validators");

const router = express.Router();

// GET /api/product-variants?productId=&materialId=&colorId=&lugWidthId=&isActive=
router.get("/", productVariantController.getProductVariants);

// GET /api/product-variants/sku/:sku
router.get(
  "/sku/:sku",
  validate([param("sku").matches(/^[A-Za-z0-9_-]+$/).withMessage("Invalid SKU")]),
  productVariantController.getProductVariantBySku
);

// GET /api/product-variants/:id
router.get("/:id", validate([idParam()]), productVariantController.getProductVariantById);

// GET /api/product-variants/:id/compatibility — "Fits" list for the product page
router.get(
  "/:id/compatibility",
  validate([idParam()]),
  compatibilityController.getVariantCompatibility
);

// POST /api/product-variants (admin)
router.post(
  "/",
  staffOnly("catalog"),
  validate(productVariantRules(false)),
  productVariantController.createProductVariant
);

// PUT /api/product-variants/:id (admin, partial body)
router.put(
  "/:id",
  staffOnly("catalog"),
  validate([idParam(), ...productVariantRules(true)]),
  productVariantController.updateProductVariant
);

// PATCH /api/product-variants/:id/status (admin, { isActive })
router.patch(
  "/:id/status",
  staffOnly("catalog"),
  validate(statusRules),
  productVariantController.setProductVariantStatus
);

module.exports = router;
