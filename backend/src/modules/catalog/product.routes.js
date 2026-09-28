const express = require("express");
const { param } = require("express-validator");

const productController = require("./product.controller");
const { productRules } = require("./product.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");
const { idParam, statusRules, SLUG_PATTERN } = require("../../utils/validators");

const router = express.Router();

// GET /api/products?categoryId=&collectionId=&materialId=&strapType=&isFeatured=&isNewArrival=&isBestSeller=&isSale=&isActive=
router.get("/", productController.getProducts);

// GET /api/products/slug/:slug
router.get(
  "/slug/:slug",
  validate([param("slug").matches(SLUG_PATTERN).withMessage("Invalid slug")]),
  productController.getProductBySlug
);

// GET /api/products/:id
router.get("/:id", validate([idParam()]), productController.getProductById);

// POST /api/products (admin)
router.post("/", adminOnly, validate(productRules(false)), productController.createProduct);

// PUT /api/products/:id (admin, partial body)
router.put(
  "/:id",
  adminOnly,
  validate([idParam(), ...productRules(true)]),
  productController.updateProduct
);

// PATCH /api/products/:id/status (admin, { isActive })
router.patch("/:id/status", adminOnly, validate(statusRules), productController.setProductStatus);

module.exports = router;
