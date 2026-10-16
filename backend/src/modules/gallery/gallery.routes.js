const express = require("express");
const { body, query } = require("express-validator");

const galleryService = require("./gallery.service");
const validate = require("../../middleware/validate");
const { authenticate, staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, isUploadedImage } = require("../../utils/validators");
const { GALLERY_STATUSES } = require("../../constants/enums");

const pageRules = [
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer").toInt(),
  query("limit").optional().isInt({ min: 1, max: 48 }).withMessage("limit must be between 1 and 48").toInt(),
];

const submitRules = [
  body("image")
    .exists({ values: "falsy" })
    .withMessage("Add a photo")
    .bail()
    .isString()
    .bail()
    .custom(isUploadedImage)
    .withMessage("The photo must be uploaded first"),
  body("caption").optional().isString().trim().isLength({ max: 200 }).withMessage("Keep the caption under 200 characters"),
  body("watchName").optional().isString().trim().isLength({ max: 80 }).withMessage("Keep the watch name under 80 characters"),
  body("productId").optional({ values: "falsy" }).isMongoId().withMessage("Choose a strap from your orders"),
];

const router = express.Router();

// GET /api/gallery?productId=&page=&limit= — approved photos (public)
router.get("/", validate([...pageRules, query("productId").optional().isMongoId().withMessage("Invalid productId")]), async (req, res) => {
  const { items, meta } = await galleryService.listPublic({
    productId: req.query.productId,
    page: req.query.page || 1,
    limit: req.query.limit || 12,
  });
  sendSuccess(res, { message: "Gallery photos", data: items, meta });
});

// GET /api/gallery/mine — the customer's photos with their status
router.get("/mine", authenticate, async (req, res) => {
  sendSuccess(res, { message: "Your photos", data: await galleryService.listMine(req.user.userId) });
});

// GET /api/gallery/my-straps — straps from delivered orders, to tag a photo with
router.get("/my-straps", authenticate, async (req, res) => {
  sendSuccess(res, { message: "Your straps", data: await galleryService.myStraps(req.user.userId) });
});

// POST /api/gallery — { image, caption?, watchName?, productId? }; waits for approval
router.post("/", authenticate, validate(submitRules), async (req, res) => {
  const data = await galleryService.submitPhoto(req.user.userId, req.body);
  sendSuccess(res, { status: 201, message: "Thanks! Your photo will appear once we have approved it.", data });
});

// DELETE /api/gallery/:id — the customer removes their own photo
router.delete("/:id", authenticate, validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Photo removed", data: await galleryService.deleteMine(req.user.userId, req.params.id) });
});

// GET /api/gallery/manage?status= — moderation queue (admin)
router.get(
  "/manage",
  staffOnly("community"),
  validate([...pageRules, query("status").optional().isIn(GALLERY_STATUSES).withMessage("Unknown status")]),
  async (req, res) => {
    const { items, meta } = await galleryService.listForAdmin({
      status: req.query.status,
      page: req.query.page || 1,
      limit: req.query.limit || 20,
    });
    sendSuccess(res, { message: "Gallery photos", data: items, meta });
  }
);

// PATCH /api/gallery/:id/status — { status, note? } (admin)
router.patch(
  "/:id/status",
  staffOnly("community"),
  validate([
    idParam(),
    body("status").isIn(GALLERY_STATUSES).withMessage(`status must be one of: ${GALLERY_STATUSES.join(", ")}`),
    body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 300 }).withMessage("Keep the note under 300 characters"),
  ]),
  async (req, res) => {
    const data = await galleryService.setStatus(req.params.id, req.body, req.user.userId);
    sendSuccess(res, { message: `Photo ${data.status}`, data });
  }
);

module.exports = router;
