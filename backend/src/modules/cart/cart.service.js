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

const getCart = async (userId) => pricedCart(await getOrCreateCart(userId));

const MAX_TRIES = 8;

// A short random pause before trying again, so requests that clashed do not clash again.
const pause = (attempt) => new Promise((resolve) => setTimeout(resolve, Math.random() * 15 * (attempt + 1)));

const plainItems = (items) => items.map(({ variantId, quantity, addedAt }) => ({ variantId, quantity, addedAt }));

/**
 * Changes a cart safely when requests arrive together (two tabs, a double
 * click, a merge right after login). `change` gets a copy of the lines and
 * returns { items, ...anything } or throws an AppError; the new lines are
 * saved only if the cart's revision is still the one that was read,
 * otherwise the change runs again on the fresh cart.
 */
const mutateCart = async (userId, change) => {
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    await getOrCreateCart(userId);
    // Read raw: a cart saved before `revision` existed has none (null matches it).
    const cart = await Cart.findOne({ userId }).lean();
    const result = await change(plainItems(cart.items));
    const saved = await Cart.updateOne(
      { _id: cart._id, revision: cart.revision ?? null },
      // A changed cart can get a new reminder later (E50).
      { $set: { items: result.items, reminderSentAt: null }, $inc: { revision: 1 } },
      { runValidators: true }
    );
    if (saved.modifiedCount === 1) return { ...result, cart: { userId, items: result.items } };
    await pause(attempt);
  }
  throw new AppError("Your cart changed at the same moment. Please try again.", 409);
};

const sameVariant = (variantId) => (item) => String(item.variantId) === String(variantId);

/** Adds to the existing quantity when the variant is already in the cart. */
const addItem = async (userId, { variantId, quantity }) => {
  const variant = await loadVariant(variantId);
  const { cart } = await mutateCart(userId, (items) => {
    const line = items.find(sameVariant(variantId));
    if (!line && items.length >= commerce.maxCartItems) {
      throw new AppError(`Your cart can hold up to ${commerce.maxCartItems} different straps`, 400);
    }
    const nextQuantity = (line ? line.quantity : 0) + quantity;
    assertBuyable(variant, nextQuantity);
    if (line) line.quantity = nextQuantity;
    else items.push({ variantId, quantity, addedAt: new Date() });
    return { items };
  });
  return pricedCart(cart);
};

/**
 * Adds several straps at once (a set): every one is checked first, so
 * either all of them go into the cart or none do.
 */
const addItems = async (userId, requested) => {
  const wanted = new Map();
  for (const { variantId, quantity } of requested) wanted.set(String(variantId), (wanted.get(String(variantId)) ?? 0) + quantity);
  const variants = new Map(await Promise.all([...wanted.keys()].map(async (variantId) => [variantId, await loadVariant(variantId)])));

  const { cart } = await mutateCart(userId, (items) => {
    const newLines = [...wanted.keys()].filter((variantId) => !items.some(sameVariant(variantId))).length;
    if (items.length + newLines > commerce.maxCartItems) {
      throw new AppError(`Your cart can hold up to ${commerce.maxCartItems} different straps`, 400);
    }

    for (const [variantId, quantity] of wanted) {
      const line = items.find(sameVariant(variantId));
      const variant = variants.get(variantId);
      try {
        assertBuyable(variant, (line ? line.quantity : 0) + quantity);
      } catch (error) {
        // Say which strap of the set is the problem.
        if (variant?.productId?.name) error.message = `${variant.productId.name}: ${error.message}`;
        throw error;
      }
    }
    for (const [variantId, quantity] of wanted) {
      const line = items.find(sameVariant(variantId));
      if (line) line.quantity += quantity;
      else items.push({ variantId, quantity, addedAt: new Date() });
    }
    return { items };
  });
  return pricedCart(cart);
};

const updateItem = async (userId, variantId, quantity) => {
  const variant = await loadVariant(variantId);
  const { cart } = await mutateCart(userId, (items) => {
    const line = items.find(sameVariant(variantId));
    if (!line) throw new AppError("This strap is not in your cart", 404);
    assertBuyable(variant, quantity);
    line.quantity = quantity;
    return { items };
  });
  return pricedCart(cart);
};

const removeItem = async (userId, variantId) => {
  const { cart } = await mutateCart(userId, (items) => ({ items: items.filter((item) => !sameVariant(variantId)(item)) }));
  return pricedCart(cart);
};

const clearCart = async (userId) => {
  const { cart } = await mutateCart(userId, () => ({ items: [] }));
  return pricedCart(cart);
};

/**
 * Moves a guest cart into the account after login. Merging must never
 * fail: unavailable items are skipped and quantities are capped at what
 * can be bought.
 */
const mergeGuestCart = async (userId, guestItems) => {
  const variants = await ProductVariant.find({ _id: { $in: guestItems.map((item) => item.variantId) } })
    .populate({ path: "productId", select: "isActive" })
    .lean();
  const byId = new Map(variants.map((variant) => [String(variant._id), variant]));

  const { cart, skipped } = await mutateCart(userId, (items) => {
    let skippedCount = 0;
    for (const { variantId, quantity } of guestItems) {
      const variant = byId.get(String(variantId));
      const max = variant && isPurchasable(variant) ? maxBuyable(variant) : 0;
      const line = items.find(sameVariant(variantId));

      if (max === 0 || (!line && items.length >= commerce.maxCartItems)) {
        skippedCount += 1;
        continue;
      }

      const merged = Math.min((line ? line.quantity : 0) + quantity, max);
      if (line) line.quantity = merged;
      else items.push({ variantId, quantity: merged, addedAt: new Date() });
    }
    return { items, skipped: skippedCount };
  });

  return { ...(await pricedCart(cart)), skipped };
};

/**
 * "Buy again" (E49): puts a past order's items back in the cart. Free gifts
 * and vintage pieces (one of a kind) are left out; an item that is switched
 * off or sold out is skipped, and a quantity is capped at what can be bought.
 * Never fails for one item: the answer says what went in and what did not.
 */
const buyAgain = async (userId, order) => {
  const lines = order.items.filter((item) => !item.isGift);
  const variants = await ProductVariant.find({ _id: { $in: lines.map((item) => item.variantId) } })
    .populate({ path: "productId", select: "isActive" })
    .lean();
  const byId = new Map(variants.map((variant) => [String(variant._id), variant]));

  const { cart, added, skipped } = await mutateCart(userId, (items) => {
    const result = { items, added: [], skipped: [] };
    for (const item of lines) {
      const name = [item.productName, item.variantName].filter(Boolean).join(" · ");
      if (item.condition === "vintage") {
        result.skipped.push({ name, reason: "Vintage pieces are one of a kind" });
        continue;
      }
      const variant = byId.get(String(item.variantId));
      if (!variant || !isPurchasable(variant)) {
        result.skipped.push({ name, reason: "No longer available" });
        continue;
      }
      const line = items.find(sameVariant(item.variantId));
      const room = maxBuyable(variant) - (line ? line.quantity : 0);
      if (room <= 0) {
        result.skipped.push({ name, reason: maxBuyable(variant) === 0 ? "Out of stock" : "Already in your cart" });
        continue;
      }
      if (!line && items.length >= commerce.maxCartItems) {
        result.skipped.push({ name, reason: "Your cart is full" });
        continue;
      }
      const quantity = Math.min(item.quantity, room);
      if (line) line.quantity += quantity;
      else items.push({ variantId: item.variantId, quantity, addedAt: new Date() });
      result.added.push({ name, quantity, short: quantity < item.quantity });
    }
    return result;
  });

  return { cart: await pricedCart(cart), added, skipped };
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
  buyAgain,
  previewCart,
};
