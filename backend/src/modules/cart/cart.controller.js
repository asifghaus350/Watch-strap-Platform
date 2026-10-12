const cartService = require("./cart.service");
const { sendSuccess } = require("../../utils/response");

const getCart = async (req, res) => {
  const data = await cartService.getCart(req.user.userId);
  sendSuccess(res, { message: "Cart retrieved", data });
};

const addItem = async (req, res) => {
  const data = await cartService.addItem(req.user.userId, {
    variantId: req.body.variantId,
    quantity: req.body.quantity || 1,
  });
  sendSuccess(res, { status: 201, message: "Added to cart", data });
};

const addItems = async (req, res) => {
  const data = await cartService.addItems(req.user.userId, req.body.items);
  sendSuccess(res, { status: 201, message: "Added to cart", data });
};

const updateItem = async (req, res) => {
  const data = await cartService.updateItem(req.user.userId, req.params.variantId, req.body.quantity);
  sendSuccess(res, { message: "Cart updated", data });
};

const removeItem = async (req, res) => {
  const data = await cartService.removeItem(req.user.userId, req.params.variantId);
  sendSuccess(res, { message: "Removed from cart", data });
};

const clearCart = async (req, res) => {
  const data = await cartService.clearCart(req.user.userId);
  sendSuccess(res, { message: "Cart cleared", data });
};

const mergeGuestCart = async (req, res) => {
  const { skipped, ...data } = await cartService.mergeGuestCart(req.user.userId, req.body.items);
  const message = skipped
    ? `Cart merged; ${skipped} unavailable item(s) were not added`
    : "Cart merged";
  sendSuccess(res, { message, data: { ...data, skipped } });
};

const previewCart = async (req, res) => {
  const data = await cartService.previewCart(req.body.items);
  sendSuccess(res, { message: "Cart priced", data });
};

module.exports = {
  getCart,
  addItem,
  addItems,
  updateItem,
  removeItem,
  clearCart,
  mergeGuestCart,
  previewCart,
};
