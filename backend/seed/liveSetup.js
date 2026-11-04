/**
 * Fills an EMPTY live database with the shop you built on your laptop
 * (M10 Part 4, `npm run setup:live`, see scripts/setupLive.js).
 *
 * Copied, with the same ids so every link between them still holds:
 * strap types and other categories, collections, materials, colours, lug
 * widths, the Find My Strap watch list and fits, watch brands, products and
 * their colours/sizes (with stock), promo tiles, strap sets, promotions,
 * coupons, pages, blog posts, FAQ and store settings.
 *
 * Never copied: accounts, orders, payments, carts, wishlists, reviews,
 * customer photos, support requests, subscribers, the activity log and every
 * other customer or demo record. Ratings, sold counts and offer use counts
 * start again at 0. A fresh owner account is made instead of the demo ones.
 *
 * Photos stored on the laptop (http://localhost:5000/uploads/...) are
 * uploaded once each (to Cloudinary, by the caller's `uploadFile`) and the
 * copied records point to the new addresses. A photo whose file is missing
 * is left out and reported.
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const MODELS_DIR = path.join(__dirname, "../src/models");

// Collection names (MongoDB's, as the models create them).
const COPIED = [
  "categories",
  "collections",
  "materials",
  "colors",
  "lugwidths",
  "watchbrands",
  "watchseries",
  "watchmodels",
  "watchsizes",
  "compatibilitymappings",
  "watchmakers",
  "products",
  "productvariants",
  "promotiles",
  "bundles",
  "promotions",
  "coupons",
  "cmspages",
  "blogposts",
  "faqs",
  "storesettings",
];

// Numbers that described the laptop's demo orders and reviews.
const RESET = {
  products: { ratingAvg: 0, ratingCount: 0, soldCount: 0 },
  promotions: { usedCount: 0 },
  coupons: { usedCount: 0 },
};

const LOCAL_UPLOAD = /https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/uploads\/[^\s)"'<>]+/g;
const PLACEHOLDER = /placehold\.co/;
const REMOVE = Symbol("remove");

const isPlainObject = (value) => value !== null && typeof value === "object" && value.constructor === Object;

/** The path inside the uploads folder, e.g. "2026/11/<id>-1600.webp". */
const uploadPathOf = (url) => decodeURIComponent(new URL(url).pathname.replace(/^\/uploads\//, ""));

/**
 * Rewrites every laptop photo address inside a record, uploading each file
 * once. Arrays lose photos whose file is gone; other fields keep their text.
 */
const photoMover = (uploadFile) => {
  const moved = new Map();
  const missing = new Set();

  const move = (url) => {
    if (!moved.has(url)) {
      moved.set(
        url,
        uploadFile(uploadPathOf(url)).catch((error) => {
          if (error.code !== "ENOENT") throw error;
          missing.add(url);
          return null;
        })
      );
    }
    return moved.get(url);
  };

  const rewrite = async (value) => {
    if (typeof value === "string") {
      const found = value.match(LOCAL_UPLOAD);
      if (!found) return value;
      let text = value;
      for (const url of new Set(found)) {
        const next = await move(url);
        if (next === null && text === url) return REMOVE;
        if (next) text = text.split(url).join(next);
      }
      return text;
    }
    if (Array.isArray(value)) {
      const items = [];
      for (const item of value) {
        const next = await rewrite(item);
        if (next !== REMOVE) items.push(next);
      }
      return items;
    }
    if (isPlainObject(value)) {
      const copy = {};
      for (const [key, item] of Object.entries(value)) {
        const next = await rewrite(item);
        copy[key] = next === REMOVE ? "" : next;
      }
      return copy;
    }
    return value; // ObjectId, Date, numbers...
  };

  const uploaded = async () => (await Promise.all(moved.values())).filter(Boolean).length;
  return { rewrite, missing, uploaded };
};

/** Collections of the target that already hold documents. */
const nonEmptyCollections = async (db) => {
  const names = (await db.listCollections().toArray()).map((item) => item.name).filter((name) => !name.startsWith("system."));
  const full = [];
  for (const name of names) {
    if (await db.collection(name).estimatedDocumentCount()) full.push(name);
  }
  return full;
};

/** Products that would show only demo placeholder pictures. */
const productsWithoutPhotos = (products, variants) => {
  const real = (list) => (list || []).some((url) => typeof url === "string" && url && !PLACEHOLDER.test(url));
  const withPhoto = new Set(variants.filter((variant) => real(variant.images)).map((variant) => String(variant.productId)));
  return products.filter((product) => !real(product.images) && !withPhoto.has(String(product._id))).map((product) => product.name);
};

/** Text that only makes sense on the laptop (localhost links, demo addresses). */
const laptopLeftovers = (docs) => {
  const found = new Set();
  const look = (value) => {
    if (typeof value === "string") {
      for (const match of value.match(/https?:\/\/(?:localhost|127\.0\.0\.1)[^\s)"'<>]*|[\w.+-]+@(?:watchstrap\.local|example\.com)/g) || []) found.add(match);
    } else if (Array.isArray(value)) value.forEach(look);
    else if (isPlainObject(value)) Object.values(value).forEach(look);
  };
  docs.forEach(look);
  return [...found];
};

/**
 * @param {object} options
 * @param {import("mongodb").Db} options.sourceDb the laptop's database
 * @param {{ name: string, email: string, password: string }} options.owner
 * @param {(uploadPath: string) => Promise<string>} options.uploadFile uploads one file of the uploads folder, returns its new URL
 * @param {(line: string) => void} [options.log]
 * The live database is mongoose's default connection.
 */
const setupLive = async ({ sourceDb, owner, uploadFile, log = () => {} }) => {
  const targetDb = mongoose.connection.db;
  if (!targetDb) throw new Error("Connect to the live database first");

  const full = await nonEmptyCollections(targetDb);
  if (full.length) {
    throw new Error(`The live database "${targetDb.databaseName}" is not empty (${full.join(", ")}). setup:live only fills an empty database.`);
  }

  // Photos first: if an upload fails, nothing has been written yet.
  const mover = photoMover(uploadFile);
  const copied = {};
  for (const name of COPIED) {
    const docs = await sourceDb.collection(name).find({}).toArray();
    copied[name] = [];
    for (const doc of docs) copied[name].push({ ...(await mover.rewrite(doc)), ...(RESET[name] || {}) });
  }

  // Every model, so the indexes (unique names, one default address...) exist before any data.
  fs.readdirSync(MODELS_DIR)
    .filter((file) => file.endsWith(".js"))
    .forEach((file) => require(path.join(MODELS_DIR, file)));
  for (const model of Object.values(mongoose.models)) await model.syncIndexes();

  const counts = {};
  for (const name of COPIED) {
    if (copied[name].length) await targetDb.collection(name).insertMany(copied[name], { ordered: true });
    counts[name] = copied[name].length;
    log(`${name}: ${copied[name].length}`);
  }

  const User = mongoose.model("User");
  const InventoryTransaction = mongoose.model("InventoryTransaction");
  const ownerUser = await User.create({
    name: owner.name,
    email: owner.email,
    password: owner.password,
    role: "admin",
    emailVerifiedAt: new Date(),
  });

  // The stock ledger starts with what was on the laptop, so stock history adds up.
  const opening = copied.productvariants
    .filter((variant) => variant.stock > 0)
    .map((variant) => ({
      variantId: variant._id,
      type: "adjustment",
      quantity: variant.stock,
      previousStock: 0,
      newStock: variant.stock,
      reason: "Opening stock at launch (copied from the laptop)",
      performedBy: ownerUser._id,
    }));
  if (opening.length) await InventoryTransaction.insertMany(opening);

  return {
    database: targetDb.databaseName,
    owner: ownerUser.email,
    counts,
    openingStock: opening.length,
    photosUploaded: await mover.uploaded(),
    photosMissing: [...mover.missing],
    productsWithoutPhotos: productsWithoutPhotos(copied.products, copied.productvariants),
    leftovers: laptopLeftovers([...copied.storesettings, ...copied.cmspages, ...copied.blogposts, ...copied.faqs]),
  };
};

module.exports = { setupLive, COPIED, photoMover, uploadPathOf, productsWithoutPhotos, laptopLeftovers };
