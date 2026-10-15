const express = require("express");
const { param, query } = require("express-validator");

const productController = require("./product.controller");
const reviewService = require("../reviews/review.service");
const { sendSuccess } = require("../../utils/response");
const { productRules, listProductRules } = require("./product.validator");
const validate = require("../../middleware/validate");
const { staffOnly, optionalAuth } = require("../../middleware/auth");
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

// GET /api/products/:id/reviews?sort=newest|highest|lowest&rating=&page=&limit=
// Approved reviews with the rating summary (average, count, stars breakdown).
router.get(
  "/:id/reviews",
  validate([
    idParam(),
    query("sort").optional().isIn(["newest", "highest", "lowest"]).withMessage("sort must be newest, highest or lowest"),
    query("rating").optional().isInt({ min: 1, max: 5 }).withMessage("rating must be 1 to 5"),
    query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
    query("limit").optional().isInt({ min: 1, max: 20 }).withMessage("limit must be between 1 and 20"),
  ]),
  async (req, res) => {
    const { summary, items, meta } = await reviewService.listProductReviews(req.params.id, {
      sort: req.query.sort,
      rating: req.query.rating ? Number(req.query.rating) : undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 5,
    });
    sendSuccess(res, { message: "Reviews retrieved", data: { summary, items }, meta });
  }
);

// GET /api/products/:id — product with its variants
router.get("/:id", optionalAuth, validate([idParam()]), productController.getProductById);

// POST /api/products (admin)
router.post("/", staffOnly("catalog"), validate(productRules(false)), productController.createProduct);

// PUT /api/products/:id (admin, partial body)
router.put(
  "/:id",
  staffOnly("catalog"),
  validate([idParam(), ...productRules(true)]),
  productController.updateProduct
);

// PATCH /api/products/:id/status (admin, { isActive })
router.patch("/:id/status", staffOnly("catalog"), validate(statusRules), productController.setProductStatus);

module.exports = router;
