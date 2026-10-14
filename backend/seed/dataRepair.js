/**
 * Fixes data that breaks the unique rules added in C31, so the new indexes
 * can be built on a database made before them (npm run db:sync-indexes runs
 * this first). Safe to run any number of times.
 *
 * - More than one default address: the most recently updated stays default.
 * - The same strap twice in a cart: one line, quantities added (at most 10).
 * - The same product twice in a wishlist: kept once (the first time it was saved).
 * - Promotion use counts (C29): set from the orders that used each offer
 *   and were not cancelled, for offers made before uses were counted.
 * - Names that differ only in case (products, categories, collections,
 *   materials, colours) are NOT changed: they are listed, because only a
 *   person can choose the right name. The index sync stops until they are fixed.
 */
const Address = require("../src/models/Address");
const Cart = require("../src/models/Cart");
const Wishlist = require("../src/models/Wishlist");
const Product = require("../src/models/Product");
const Category = require("../src/models/Category");
const Collection = require("../src/models/Collection");
const Material = require("../src/models/Material");
const Color = require("../src/models/Color");
const commerce = require("../src/config/commerce");
const Order = require("../src/models/Order");
const Promotion = require("../src/models/Promotion");

const fixDefaultAddresses = async () => {
  const groups = await Address.aggregate([
    { $match: { isDefault: true } },
    { $sort: { updatedAt: -1, _id: -1 } },
    { $group: { _id: "$userId", ids: { $push: "$_id" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);
  for (const group of groups) {
    await Address.updateMany({ _id: { $in: group.ids.slice(1) } }, { $set: { isDefault: false } });
  }
  return groups.length;
};

const mergeCartLines = async () => {
  let fixed = 0;
  for await (const cart of Cart.find({ "items.1": { $exists: true } }).lean().cursor()) {
    const lines = new Map();
    for (const item of cart.items) {
      const key = String(item.variantId);
      const line = lines.get(key);
      if (line) line.quantity = Math.min(line.quantity + item.quantity, commerce.maxQuantityPerItem);
      else lines.set(key, { ...item });
    }
    if (lines.size === cart.items.length) continue;
    await Cart.updateOne({ _id: cart._id }, { $set: { items: [...lines.values()] }, $inc: { revision: 1 } });
    fixed += 1;
  }
  return fixed;
};

const dedupeWishlists = async () => {
  let fixed = 0;
  for await (const wishlist of Wishlist.find({ "items.1": { $exists: true } }).lean().cursor()) {
    const seen = new Set();
    const items = [...wishlist.items]
      .sort((a, b) => new Date(a.addedAt) - new Date(b.addedAt))
      .filter((item) => !seen.has(String(item.productId)) && seen.add(String(item.productId)));
    if (items.length === wishlist.items.length) continue;
    await Wishlist.updateOne({ _id: wishlist._id }, { $set: { items } });
    fixed += 1;
  }
  return fixed;
};

/** Names used more than once, ignoring case: [{ model, name, count }]. */
const duplicateNames = async () => {
  const found = [];
  for (const Model of [Product, Category, Collection, Material, Color]) {
    const rows = await Model.aggregate([
      { $group: { _id: { $toLower: "$name" }, names: { $addToSet: "$name" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]);
    for (const row of rows) found.push({ model: Model.modelName, name: row.names.join(" / "), count: row.count });
  }
  return found;
};

const recountPromotionUses = async () => {
  const rows = await Order.aggregate([
    { $match: { orderStatus: { $ne: "cancelled" }, "promotions.0": { $exists: true } } },
    { $unwind: "$promotions" },
    { $match: { "promotions.type": { $ne: "set" } } },
    { $group: { _id: "$promotions.promotionId", orders: { $sum: 1 } } },
  ]);
  const used = new Map(rows.map((row) => [String(row._id), row.orders]));
  let fixed = 0;
  for (const promotion of await Promotion.find().select("usedCount").lean()) {
    const count = used.get(String(promotion._id)) ?? 0;
    if ((promotion.usedCount ?? 0) === count) continue;
    await Promotion.updateOne({ _id: promotion._id }, { $set: { usedCount: count } });
    fixed += 1;
  }
  return fixed;
};

const repairData = async () => ({
  defaultAddresses: await fixDefaultAddresses(),
  carts: await mergeCartLines(),
  wishlists: await dedupeWishlists(),
  promotionUses: await recountPromotionUses(),
  duplicateNames: await duplicateNames(),
});

module.exports = { repairData };
