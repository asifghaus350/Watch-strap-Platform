const express = require("express");

const couponService = require("./coupon.service");
const checkoutService = require("../orders/checkout.service");
const {
  createCouponRules,
  updateCouponRules,
  couponIdRules,
  couponStatusRules,
  listCouponRules,
  validateCouponRules,
} = require("./coupon.validator");
const validate = require("../../middleware/validate");
const { authenticate, adminOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

// POST /api/coupons/validate — { code } → the customer's cart priced with it
router.post("/validate", authenticate, validate(validateCouponRules), async (req, res) => {
  const data = await checkoutService.quote(req.user.userId, { couponCode: req.body.code });
  sendSuccess(res, { message: `Coupon ${data.summary.coupon.code} applied`, data });
});

// GET /api/coupons/offers — coupons shown on the site (public, "Offers available")
router.get("/offers", async (req, res) => {
  const data = await couponService.listPublicOffers();
  sendSuccess(res, { message: "Offers retrieved", data });
});

// Everything below is coupon management for admins.
router.use(adminOnly);

// GET /api/coupons?search=&isActive=&page=&limit=
router.get("/", validate(listCouponRules), async (req, res) => {
  const { items, meta } = await couponService.listCoupons({
    search: req.query.search,
    isActive: req.query.isActive === undefined ? undefined : req.query.isActive === "true",
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 10,
  });
  sendSuccess(res, { message: "Coupons retrieved", data: items, meta });
});

// POST /api/coupons
router.post("/", validate(createCouponRules), async (req, res) => {
  const data = await couponService.createCoupon(req.body);
  sendSuccess(res, { status: 201, message: "Coupon created", data });
});

// GET /api/coupons/:id
router.get("/:id", validate(couponIdRules), async (req, res) => {
  const data = await couponService.getCoupon(req.params.id);
  sendSuccess(res, { message: "Coupon retrieved", data });
});

// PUT /api/coupons/:id (partial body)
router.put("/:id", validate(updateCouponRules), async (req, res) => {
  const data = await couponService.updateCoupon(req.params.id, req.body);
  sendSuccess(res, { message: "Coupon updated", data });
});

// PATCH /api/coupons/:id/status — { isActive }
router.patch("/:id/status", validate(couponStatusRules), async (req, res) => {
  const data = await couponService.setCouponStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: `Coupon ${req.body.isActive ? "activated" : "deactivated"}`, data });
});

module.exports = router;
