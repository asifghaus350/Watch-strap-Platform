const express = require("express");
const { param } = require("express-validator");

const wishlistService = require("./wishlist.service");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const productParam = [param("productId").isMongoId().withMessage("Invalid productId")];

const router = express.Router();

router.use(authenticate);

// GET /api/wishlist — saved products as listing cards, newest first
router.get("/", async (req, res) => {
  const data = await wishlistService.getWishlist(req.user.userId);
  sendSuccess(res, { message: "Wishlist retrieved", data });
});

// POST /api/wishlist/:productId — saving twice is a no-op
router.post("/:productId", validate(productParam), async (req, res) => {
  const { items, added } = await wishlistService.addProduct(req.user.userId, req.params.productId);
  sendSuccess(res, {
    status: added ? 201 : 200,
    message: added ? "Saved to wishlist" : "Already in your wishlist",
    data: items,
  });
});

// DELETE /api/wishlist/:productId
router.delete("/:productId", validate(productParam), async (req, res) => {
  const data = await wishlistService.removeProduct(req.user.userId, req.params.productId);
  sendSuccess(res, { message: "Removed from wishlist", data });
});

module.exports = router;
