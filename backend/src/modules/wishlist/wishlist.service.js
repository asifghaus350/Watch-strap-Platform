const Wishlist = require("../../models/Wishlist");
const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const AppError = require("../../errors/AppError");
const { maxWishlistItems } = require("../../config/commerce");

/** Atomic get-or-create (see the cart service for why). */
const getOrCreate = async (userId) => {
  try {
    return await Wishlist.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, items: [] } },
      { upsert: true, returnDocument: "after" }
    );
  } catch (error) {
    if (error.code === 11000) return Wishlist.findOne({ userId });
    throw error;
  }
};

/**
 * Wishlist entries as listing cards, newest first. Products that have been
 * deactivated stay visible with available: false so the customer knows why
 * they can no longer buy them.
 */
const toCards = async (wishlist) => {
  const ids = wishlist.items.map((item) => item.productId);

  const [products, inStockIds] = await Promise.all([
    Product.find({ _id: { $in: ids } })
      .select("name slug images minPrice onSale isActive ratingAvg ratingCount")
      .lean(),
    ProductVariant.distinct("productId", { productId: { $in: ids }, isActive: true, stock: { $gt: 0 } }),
  ]);

  const byId = new Map(products.map((product) => [String(product._id), product]));
  const inStock = new Set(inStockIds.map(String));

  return [...wishlist.items]
    .sort((a, b) => b.addedAt - a.addedAt)
    .map((item) => {
      const product = byId.get(String(item.productId));
      if (!product) return null;

      return {
        _id: product._id,
        name: product.name,
        slug: product.slug,
        image: product.images?.[0] || null,
        fromPrice: product.minPrice,
        onSale: product.onSale,
        ratingAvg: product.ratingAvg,
        ratingCount: product.ratingCount,
        inStock: inStock.has(String(product._id)),
        available: product.isActive && product.minPrice !== null,
        addedAt: item.addedAt,
      };
    })
    .filter(Boolean);
};

const getWishlist = async (userId) => toCards(await getOrCreate(userId));

/** Adding a product that is already saved is a no-op, not an error. */
const addProduct = async (userId, productId) => {
  if (!(await Product.exists({ _id: productId, isActive: true }))) {
    throw new AppError("Product not found", 404);
  }

  const wishlist = await getOrCreate(userId);
  const alreadySaved = wishlist.items.some((item) => String(item.productId) === String(productId));

  if (!alreadySaved) {
    if (wishlist.items.length >= maxWishlistItems) {
      throw new AppError(`Your wishlist can hold up to ${maxWishlistItems} products`, 400);
    }
    wishlist.items.push({ productId });
    await wishlist.save();
  }

  return { items: await toCards(wishlist), added: !alreadySaved };
};

const removeProduct = async (userId, productId) => {
  const wishlist = await getOrCreate(userId);
  wishlist.items = wishlist.items.filter((item) => String(item.productId) !== String(productId));
  await wishlist.save();
  return toCards(wishlist);
};

module.exports = {
  getWishlist,
  addProduct,
  removeProduct,
};
