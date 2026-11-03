/**
 * Keeps the photos you uploaded on your own computer through a re-seed.
 *
 * `npm run seed` replaces every product with the demo ones, which carry
 * placeholder pictures. Before it wipes the database, `savePhotos` writes
 * the real photos of every product and variant (by product slug and variant
 * SKU) to seed/local/photos.json, merged with what was saved before. After
 * the demo data is in, `restorePhotos` puts them back on the products that
 * still exist. The file is not in Git; it only knows this computer's photos.
 *
 * Only databases used for your own work keep photos: e2e and check
 * databases (names ending in _e2e or _check) are seeded as they are.
 */
const fs = require("fs");
const path = require("path");

const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const uploadConfig = require("../src/config/uploads");

// SEED_PHOTOS_FILE lets tests use a file of their own.
const FILE = process.env.SEED_PHOTOS_FILE || path.join(__dirname, "local", "photos.json");

const keepsPhotos = (databaseName) => !/_(e2e|check)$/.test(databaseName || "");

// A photo you added: an upload, or any address that is not a seed placeholder.
const isReal = (url) => typeof url === "string" && url !== "" && !/placehold\.co/.test(url);

// An upload whose file is gone (the uploads folder was cleared) is left out.
const stillThere = (url) => {
  const match = /\/uploads\/(.+)$/.exec(url);
  if (!match || /^https:\/\/res\.cloudinary\.com\//.test(url)) return true;
  return fs.existsSync(path.join(uploadConfig.dir, ...match[1].split("/")));
};

const readSaved = () => {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { products: {} };
  }
};

/**
 * Saves the real photos now in the database. A product is saved with all its
 * variants once any of them has a real photo, so a restore can also clear
 * the placeholders that would otherwise show first.
 * @returns {number} products saved this time
 */
const savePhotos = async () => {
  const saved = readSaved();
  const [products, variants] = await Promise.all([
    Product.find({}).select("slug images").lean(),
    ProductVariant.find({}).select("productId sku images").lean(),
  ]);
  const variantsOf = new Map();
  for (const variant of variants) {
    const key = String(variant.productId);
    if (!variantsOf.has(key)) variantsOf.set(key, []);
    variantsOf.get(key).push(variant);
  }

  let count = 0;
  for (const product of products) {
    const own = variantsOf.get(String(product._id)) || [];
    const images = (product.images || []).filter(isReal);
    const byVariant = Object.fromEntries(own.map((variant) => [variant.sku, (variant.images || []).filter(isReal)]));
    if (!images.length && !Object.values(byVariant).some((list) => list.length)) continue;
    saved.products[product.slug] = { images, variants: byVariant };
    count += 1;
  }

  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, `${JSON.stringify(saved, null, 1)}\n`);
  return count;
};

/** Puts the saved photos back on the products and variants that exist again. @returns {number} */
const restorePhotos = async () => {
  const { products: saved } = readSaved();
  let count = 0;
  for (const [slug, entry] of Object.entries(saved)) {
    const product = await Product.findOne({ slug }).select("_id kind").lean();
    if (!product) continue;
    const variants = await ProductVariant.find({ productId: product._id }).select("sku").lean();
    const images = entry.images.filter(stillThere);
    const byVariant = new Map(variants.map((variant) => [variant.sku, (entry.variants[variant.sku] || []).filter(stillThere)]));
    // Nothing left to show: keep the demo pictures rather than none.
    if (!images.length && ![...byVariant.values()].some((list) => list.length)) continue;

    await Product.updateOne({ _id: product._id }, { $set: { images } }, { runValidators: false });
    for (const [sku, list] of byVariant) {
      await ProductVariant.updateOne({ productId: product._id, sku }, { $set: { images: list } });
    }
    count += 1;
  }
  return count;
};

module.exports = { FILE, keepsPhotos, savePhotos, restorePhotos };
