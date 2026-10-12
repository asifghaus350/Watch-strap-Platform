const { body, param } = require("express-validator");

const commerce = require("../../config/commerce");

const quantityRule = (chain) =>
  chain
    .isInt({ min: 1, max: commerce.maxQuantityPerItem })
    .withMessage(`Quantity must be a whole number from 1 to ${commerce.maxQuantityPerItem}`)
    .toInt();

const variantParam = param("variantId").isMongoId().withMessage("Invalid variantId");

// POST /api/cart/items
const addItemRules = [
  body("variantId").isMongoId().withMessage("variantId must be a valid id"),
  quantityRule(body("quantity").optional()),
];

// POST /api/cart/items/bulk — a set: up to 10 straps at once
const addItemsRules = [
  body("items").isArray({ min: 1, max: 10 }).withMessage("items must be a list of 1 to 10 straps"),
  body("items.*.variantId").isMongoId().withMessage("Each item needs a valid variantId"),
  quantityRule(body("items.*.quantity")),
];

// PUT /api/cart/items/:variantId
const updateItemRules = [
  variantParam,
  quantityRule(body("quantity").exists().withMessage("Quantity is required").bail()),
];

const variantParamRules = [variantParam];

/** A guest cart sent from the browser: [{ variantId, quantity }] */
const guestItemsRules = [
  body("items")
    .isArray({ max: commerce.maxCartItems })
    .withMessage(`items must be an array of up to ${commerce.maxCartItems} entries`),
  body("items.*.variantId").isMongoId().withMessage("Each item needs a valid variantId"),
  quantityRule(body("items.*.quantity")),
];

module.exports = {
  addItemRules,
  addItemsRules,
  updateItemRules,
  variantParamRules,
  guestItemsRules,
};
