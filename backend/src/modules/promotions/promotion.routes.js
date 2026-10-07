const express = require("express");

const promotionService = require("./promotion.service");
const {
  createPromotionRules,
  updatePromotionRules,
  promotionIdRules,
  promotionStatusRules,
  listPromotionRules,
} = require("./promotion.validator");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

// GET /api/promotions/live — public: offers running now, for product pages and the cart
router.get("/live", async (req, res) => {
  const data = await promotionService.listLivePromotions();
  sendSuccess(res, { message: "Live promotions retrieved", data });
});

// Everything below is promotion management for admins.
router.use(adminOnly);

// GET /api/promotions?search=&type=&state=live|scheduled|ended|off&page=&limit=
router.get("/", validate(listPromotionRules), async (req, res) => {
  const { items, meta } = await promotionService.listPromotions({
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : undefined,
    type: req.query.type || undefined,
    state: req.query.state || undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendSuccess(res, { message: "Promotions retrieved", data: items, meta });
});

// POST /api/promotions
router.post("/", validate(createPromotionRules), async (req, res) => {
  const data = await promotionService.createPromotion(req.body, req.user.userId);
  sendSuccess(res, { status: 201, message: `Promotion ${data.name} created`, data });
});

// GET /api/promotions/:id
router.get("/:id", validate(promotionIdRules), async (req, res) => {
  const data = await promotionService.getPromotion(req.params.id);
  sendSuccess(res, { message: "Promotion retrieved", data });
});

// PUT /api/promotions/:id — partial
router.put("/:id", validate(updatePromotionRules), async (req, res) => {
  const data = await promotionService.updatePromotion(req.params.id, req.body);
  sendSuccess(res, { message: `Promotion ${data.name} updated`, data });
});

// PATCH /api/promotions/:id/status — { isActive }
router.patch("/:id/status", validate(promotionStatusRules), async (req, res) => {
  const data = await promotionService.setPromotionStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: `Promotion ${data.name} ${data.isActive ? "turned on" : "turned off"}`, data });
});

module.exports = router;
