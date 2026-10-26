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

  const [products, inStockIds, dialPhotos] = await Promise.all([
    Product.find({ _id: { $in: ids } })
      .select("name slug images minPrice onSale isActive ratingAvg ratingCount kind condition")
      .lean(),
    ProductVariant.distinct("productId", { productId: { $in: ids }, isActive: true, stock: { $gt: 0 } }),
    // A watch may keep its photos on its dial colours.
    ProductVariant.find({ productId: { $in: ids }, isActive: true, "images.0": { $exists: true } }).select("productId images").lean(),
  ]);
  const dialPhotoOf = new Map();
  for (const variant of dialPhotos) {
    if (!dialPhotoOf.has(String(variant.productId))) dialPhotoOf.set(String(variant.productId), variant.images[0]);
  }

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
        // "watch" (Watch Reborn) or "strap": watches open at /reborn/watch/:slug.
        kind: product.kind === "watch" ? "watch" : "strap",
        condition: product.condition || null,
        image: product.images?.[0] || dialPhotoOf.get(String(product._id)) || null,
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

/**
 * Adding a product that is already saved is a no-op, not an error. The add
 * is one conditional update (not saved yet, and room left), so two
 * requests at once can never save the same product twice.
 */
const addProduct = async (userId, productId) => {
  if (!(await Product.exists({ _id: productId, isActive: true }))) {
    throw new AppError("Product not found", 404);
  }

  await getOrCreate(userId);
  const pushed = await Wishlist.updateOne(
    { userId, "items.productId": { $ne: productId }, [`items.${maxWishlistItems - 1}`]: { $exists: false } },
    { $push: { items: { productId, addedAt: new Date() } } }
  );

  const wishlist = await Wishlist.findOne({ userId });
  if (!pushed.modifiedCount && !wishlist.items.some((item) => String(item.productId) === String(productId))) {
    throw new AppError(`Your wishlist can hold up to ${maxWishlistItems} products`, 400);
  }

  return { items: await toCards(wishlist), added: pushed.modifiedCount === 1 };
};

const removeProduct = async (userId, productId) => {
  await getOrCreate(userId);
  const wishlist = await Wishlist.findOneAndUpdate({ userId }, { $pull: { items: { productId } } }, { returnDocument: "after" });
  return toCards(wishlist);
};

module.exports = {
  getWishlist,
  addProduct,
  removeProduct,
};
