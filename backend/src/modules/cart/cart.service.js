const Cart = require("../../models/Cart");
const ProductVariant = require("../../models/ProductVariant");
const AppError = require("../../errors/AppError");
const commerce = require("../../config/commerce");
const { priceItems, isPurchasable, maxBuyable } = require("./pricing");

/**
 * Atomic get-or-create. Right after login the cart page and the guest-cart
 * merge both reach here at once; a find-then-create would let both try to
 * insert and one would fail on the unique userId index.
 */
const getOrCreateCart = async (userId) => {
  try {
    return await Cart.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, items: [] } },
      { upsert: true, returnDocument: "after" }
    );
  } catch (error) {
    // Two upserts can still collide; the loser reads the winner's cart.
    if (error.code === 11000) return Cart.findOne({ userId });
    throw error;
  }
};

// Signed-in carts can get a signup offer, so pricing knows whose cart it is.
const pricedCart = async (cart) => priceItems(cart.items, { userId: cart.userId });

const loadVariant = (variantId) =>
  ProductVariant.findById(variantId).populate({ path: "productId", select: "isActive name" }).lean();

/**
 * Throws a clear error when `quantity` of this variant cannot be bought.
 * 409 = the request is valid but conflicts with current stock.
 */
const assertBuyable = (variant, quantity) => {
  if (!isPurchasable(variant)) {
    throw new AppError("This strap is no longer available", 400);
  }

  const max = maxBuyable(variant);

  if (max === 0) {
    throw new AppError("This strap is out of stock", 409);
  }

  if (quantity > max) {
    const reason =
      max < commerce.maxQuantityPerItem ? `Only ${max} left in stock` : `You can buy up to ${max} of each strap`;
    throw new AppError(reason, 409);
  }
};

const findLine = (cart, variantId) => cart.items.find((item) => String(item.variantId) === String(variantId));

const getCart = async (userId) => pricedCart(await getOrCreateCart(userId));

/** Adds to the existing quantity when the variant is already in the cart. */
const addItem = async (userId, { variantId, quantity }) => {
  const cart = await getOrCreateCart(userId);
  const variant = await loadVariant(variantId);
  const line = findLine(cart, variantId);

  if (!line && cart.items.length >= commerce.maxCartItems) {
    throw new AppError(`Your cart can hold up to ${commerce.maxCartItems} different straps`, 400);
  }

  const nextQuantity = (line ? line.quantity : 0) + quantity;
  assertBuyable(variant, nextQuantity);

  if (line) line.quantity = nextQuantity;
  else cart.items.push({ variantId, quantity });

  await cart.save();
  return pricedCart(cart);
};

/**
 * Adds several straps at once (a set): every one is checked first, so
 * either all of them go into the cart or none do.
 */
const addItems = async (userId, items) => {
  const cart = await getOrCreateCart(userId);
  const wanted = new Map();
  for (const { variantId, quantity } of items) wanted.set(String(variantId), (wanted.get(String(variantId)) ?? 0) + quantity);

  const newLines = [...wanted.keys()].filter((variantId) => !findLine(cart, variantId)).length;
  if (cart.items.length + newLines > commerce.maxCartItems) {
    throw new AppError(`Your cart can hold up to ${commerce.maxCartItems} different straps`, 400);
  }

  for (const [variantId, quantity] of wanted) {
    const line = findLine(cart, variantId);
    const variant = await loadVariant(variantId);
    try {
      assertBuyable(variant, (line ? line.quantity : 0) + quantity);
    } catch (error) {
      // Say which strap of the set is the problem.
      if (variant?.productId?.name) error.message = `${variant.productId.name}: ${error.message}`;
      throw error;
    }
  }
  for (const [variantId, quantity] of wanted) {
    const line = findLine(cart, variantId);
    if (line) line.quantity += quantity;
    else cart.items.push({ variantId, quantity });
  }

  await cart.save();
  return pricedCart(cart);
};

const updateItem = async (userId, variantId, quantity) => {
  const cart = await getOrCreateCart(userId);
  const line = findLine(cart, variantId);

  if (!line) throw new AppError("This strap is not in your cart", 404);

  assertBuyable(await loadVariant(variantId), quantity);

  line.quantity = quantity;
  await cart.save();
  return pricedCart(cart);
};

const removeItem = async (userId, variantId) => {
  const cart = await getOrCreateCart(userId);
  cart.items = cart.items.filter((item) => String(item.variantId) !== String(variantId));
  await cart.save();
  return pricedCart(cart);
};

const clearCart = async (userId) => {
  const cart = await getOrCreateCart(userId);
  cart.items = [];
  await cart.save();
  return pricedCart(cart);
};

/**
 * Moves a guest cart into the account after login. Merging must never
 * fail: unavailable items are skipped and quantities are capped at what
 * can be bought.
 */
const mergeGuestCart = async (userId, guestItems) => {
  const cart = await getOrCreateCart(userId);
  const variants = await ProductVariant.find({ _id: { $in: guestItems.map((item) => item.variantId) } })
    .populate({ path: "productId", select: "isActive" })
    .lean();
  const byId = new Map(variants.map((variant) => [String(variant._id), variant]));

  let skipped = 0;

  for (const { variantId, quantity } of guestItems) {
    const variant = byId.get(String(variantId));
    const max = variant && isPurchasable(variant) ? maxBuyable(variant) : 0;
    const line = findLine(cart, variantId);

    if (max === 0 || (!line && cart.items.length >= commerce.maxCartItems)) {
      skipped += 1;
      continue;
    }

    const merged = Math.min((line ? line.quantity : 0) + quantity, max);

    if (line) line.quantity = merged;
    else cart.items.push({ variantId, quantity: merged });
  }

  await cart.save();
  return { ...(await pricedCart(cart)), skipped };
};

/** Prices a guest cart (kept in the browser) without saving anything. */
const previewCart = (items) => priceItems(items);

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
