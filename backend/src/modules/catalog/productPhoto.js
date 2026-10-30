const ProductVariant = require("../../models/ProductVariant");

/**
 * A product's card photo. Straps and watches may keep every photo on their
 * colours (variants), so cards fall back to the first active variant photo.
 */

/** productId (string) -> first photo of an active variant, for the given products. */
const variantPhotos = async (productIds) => {
  const variants = await ProductVariant.find({ productId: { $in: productIds }, isActive: true, "images.0": { $exists: true } })
    .sort({ createdAt: 1 })
    .select("productId images")
    .lean();
  const photos = new Map();
  for (const variant of variants) {
    if (!photos.has(String(variant.productId))) photos.set(String(variant.productId), variant.images[0]);
  }
  return photos;
};

const photoOf = (product, photos) => product.images?.[0] || photos.get(String(product._id)) || null;

module.exports = { variantPhotos, photoOf };
