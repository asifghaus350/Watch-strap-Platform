const express = require("express");
const { body, query } = require("express-validator");

const reviewService = require("./review.service");
const validate = require("../../middleware/validate");
const { authenticate, staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, isUploadedImage } = require("../../utils/validators");
const { REVIEW_STATUSES } = require("../../constants/enums");
const { maxReviewImages } = require("../../config/commerce");

const ratingRule = (chain) =>
  chain.isInt({ min: 1, max: 5 }).withMessage("Choose a rating from 1 to 5 stars").bail().toInt();

const textRules = (partial) => [
  (partial ? ratingRule(body("rating").optional()) : ratingRule(body("rating").exists().withMessage("Choose a rating from 1 to 5 stars").bail())),
  body("title")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Keep the title under 100 characters"),
  (partial ? body("content").optional() : body("content").exists({ values: "falsy" }).withMessage("Tell other customers about the strap").bail())
    .isString()
    .withMessage("The review must be text")
    .bail()
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage("Write between 10 and 2,000 characters"),
  body("images")
    .optional()
    .isArray({ max: maxReviewImages })
    .withMessage(`Add up to ${maxReviewImages} photos`),
  // Only photos uploaded to this store, never links to other sites.
  body("images.*").custom(isUploadedImage).withMessage("Each photo must be an uploaded image"),
];

const createRules = [
  body("orderId").isMongoId().withMessage("Choose the order"),
  body("variantId").isMongoId().withMessage("Choose the strap"),
  ...textRules(false),
];

const updateRules = [idParam(), ...textRules(true)];

const listRules = [
  query("status").optional().isIn(REVIEW_STATUSES).withMessage("Unknown review status"),
  query("rating").optional().isInt({ min: 1, max: 5 }).withMessage("rating must be 1 to 5"),
  query("search").optional().isString().isLength({ max: 100 }),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

const statusRules = [
  idParam(),
  body("status").isIn(REVIEW_STATUSES).withMessage(`status must be one of: ${REVIEW_STATUSES.join(", ")}`),
  body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 300 }).withMessage("Keep the note under 300 characters"),
];

const router = express.Router();

// POST /api/reviews — { orderId, variantId, rating, title?, content, images? } (customer)
router.post("/", authenticate, validate(createRules), async (req, res) => {
  const data = await reviewService.createReview(req.user.userId, req.body);
  const message = data.status === "approved" ? "Thanks! Your review is now live on the product page." : "Thanks! Your review will appear once it is approved.";
  sendSuccess(res, { status: 201, message, data });
});

// GET /api/reviews/mine — the customer's own reviews and their status
// GET /api/reviews/highlights?limit= — store rating and the latest good reviews (public)
router.get(
  "/highlights",
  validate([query("limit").optional().isInt({ min: 1, max: 6 }).withMessage("limit must be between 1 and 6").toInt()]),
  async (req, res) => {
    const data = await reviewService.storeHighlights({ limit: req.query.limit || 3 });
    sendSuccess(res, { message: "Review highlights retrieved successfully", data });
  }
);

router.get("/mine", authenticate, async (req, res) => {
  const data = await reviewService.listMyReviews(req.user.userId);
  sendSuccess(res, { message: "Your reviews", data });
});

// PUT /api/reviews/:id — the author edits; live again at once, or back to moderation
router.put("/:id", authenticate, validate(updateRules), async (req, res) => {
  const data = await reviewService.updateReview(req.user.userId, req.params.id, req.body);
  const message = data.status === "approved" ? "Review updated." : "Review updated. It will appear again once it is approved.";
  sendSuccess(res, { message, data });
});

// GET /api/reviews?status=pending&rating=&search= — moderation queue (admin)
router.get("/", staffOnly("reviews"), validate(listRules), async (req, res) => {
  const { items, meta } = await reviewService.listReviews({
    status: req.query.status,
    rating: req.query.rating ? Number(req.query.rating) : undefined,
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendSuccess(res, { message: "Reviews retrieved", data: items, meta });
});

// PATCH /api/reviews/:id/status — { status, note? } (admin)
router.patch("/:id/status", staffOnly("reviews"), validate(statusRules), async (req, res) => {
  const data = await reviewService.setReviewStatus(req.params.id, req.body, req.user.userId);
  sendSuccess(res, { message: `Review ${data.status}`, data });
});

module.exports = router;
