const express = require("express");
const { param } = require("express-validator");

const productController = require("./product.controller");
const { productRules, listProductRules } = require("./product.validator");
const validate = require("../../middleware/validate");
const { adminOnly, optionalAuth } = require("../../middleware/auth");
const { idParam, statusRules, SLUG_PATTERN } = require("../../utils/validators");

const router = express.Router();

// GET /api/products — listing with search, filters, sort and pagination
// ?search=&category=&collection=&material=&color=&lugWidth=20mm
// &minPrice=&maxPrice= (rupees)&minRating=&inStock=&onSale=&newArrival=&bestSeller=&featured=
// &sort=relevance|newest|oldest|price_asc|price_desc|best_selling|top_rated|featured
// &page=&limit= (default 10, max 50)&includeInactive= (admin)
router.get("/", optionalAuth, validate(listProductRules), productController.getProducts);

// GET /api/products/slug/:slug — product page with its variants
router.get(
  "/slug/:slug",
  optionalAuth,
  validate([param("slug").matches(SLUG_PATTERN).withMessage("Invalid slug")]),
  productController.getProductBySlug
);

// GET /api/products/:id — product with its variants
router.get("/:id", optionalAuth, validate([idParam()]), productController.getProductById);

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
