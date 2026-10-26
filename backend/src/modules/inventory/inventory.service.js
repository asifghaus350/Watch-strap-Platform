const mongoose = require("mongoose");

const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const InventoryTransaction = require("../../models/InventoryTransaction");
const AppError = require("../../errors/AppError");
const { scheduleBackInStock, waitingCounts } = require("../stockAlerts/stockAlerts.service");
const { alertLowStock } = require("../notifications/staffAlerts.service");

const noRollback = () => {};

/** A vintage watch: one piece, so its stock is 0 or 1 (M11). */
const isVintagePiece = async (variantId) => {
  const variant = await ProductVariant.findById(variantId).select("productKind productId").lean();
  if (variant?.productKind !== "watch") return false;
  return Boolean(await Product.exists({ _id: variant.productId, condition: "vintage" }));
};

/**
 * Changes a variant's stock by `change` (signed) and writes the ledger row.
 * A decrease only succeeds while enough stock is left: the check and the
 * update are one atomic operation, so two checkouts can never both take
 * the last unit.
 *
 * @returns the ledger row, or null when there was not enough stock
 */
const moveStock = async (
  { variantId, change, type, reason, referenceId = null, performedBy = null, requireActive = false },
  onRollback = noRollback
) => {
  const filter = { _id: variantId };
  if (change < 0) filter.stock = { $gte: -change };
  // A vintage piece can never be in stock twice (two buyers for one watch).
  if (change > 0 && (await isVintagePiece(variantId))) filter.stock = { $lte: 1 - change };
  if (requireActive) filter.isActive = true;

  const variant = await ProductVariant.findOneAndUpdate(filter, { $inc: { stock: change } }, { returnDocument: "after" })
    .select("stock")
    .lean();

  if (!variant) return null;

  onRollback(() => ProductVariant.updateOne({ _id: variantId }, { $inc: { stock: -change } }));

  const [entry] = await InventoryTransaction.create([
    {
      variantId,
      type,
      quantity: change,
      previousStock: variant.stock - change,
      newStock: variant.stock,
      reason,
      referenceId,
      performedBy,
    },
  ]);

  onRollback(() => InventoryTransaction.deleteOne({ _id: entry._id }));

  // Sold out until now: tell the customers waiting for it.
  if (change > 0 && entry.previousStock <= 0 && entry.newStock > 0) scheduleBackInStock(variantId);
  // Fell to its low-stock level: tell the store team (once per crossing).
  if (change < 0) alertLowStock(variantId, entry.previousStock, entry.newStock);

  return entry;
};

/** Takes stock for one checkout line; 409 when it sold out meanwhile. */
const takeForOrder = async ({ variantId, quantity, name, orderId }, onRollback) => {
  const entry = await moveStock(
    { variantId, change: -quantity, type: "sale", referenceId: orderId, requireActive: true },
    onRollback
  );

  if (!entry) {
    throw new AppError(`${name} sold out while you were checking out. Please review your cart.`, 409);
  }

  return entry;
};

/** Puts an order's units back (cancellation or return). */
const restoreForOrder = ({ variantId, quantity, type, orderId, performedBy, reason }, onRollback) =>
  moveStock({ variantId, change: quantity, type, referenceId: orderId, performedBy, reason }, onRollback);

/* ---------- Admin ---------- */

/**
 * Manual stock change by an admin. `change` is signed; a reason is always
 * required so the ledger explains every correction.
 */
const adjustStock = async ({ variantId, change, type = "adjustment", reason, performedBy }) => {
  if (!(await ProductVariant.exists({ _id: variantId }))) {
    throw new AppError("Variant not found", 404);
  }

  const entry = await moveStock({ variantId, change, type, reason, performedBy });

  if (!entry) {
    throw new AppError(change > 0 ? "A vintage watch is a single piece: stock can only be 0 or 1" : "Stock cannot go below zero", 400);
  }

  return entry;
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Variants with their stock, lowest first. `lowStock` keeps only variants
 * at or below their lowStockThreshold, `outOfStock` only those with none
 * left; `search` matches SKU or product name.
 */
const inventoryFilter = async ({ lowStock = false, outOfStock = false, search }) => {
  const filter = {};

  if (outOfStock) filter.stock = { $lte: 0 };
  else if (lowStock) {
    filter.$expr = { $lte: ["$stock", "$lowStockThreshold"] };
    // A sold vintage piece (alert at 0) is not running low (M11).
    filter.$and = [{ $or: [{ productKind: { $ne: "watch" } }, { lowStockThreshold: { $gt: 0 } }] }];
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    const productIds = await Product.find({ name: pattern }).distinct("_id");
    filter.$or = [{ sku: pattern }, { productId: { $in: productIds } }];
  }
  return filter;
};

const listInventory = async ({ lowStock = false, outOfStock = false, search, page = 1, limit = 10 }) => {
  const filter = await inventoryFilter({ lowStock, outOfStock, search });

  const [variants, total] = await Promise.all([
    ProductVariant.find(filter)
      .sort({ stock: 1, sku: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("productId sku stock lowStockThreshold isActive optionLabel price")
      .populate([
        { path: "productId", select: "name slug" },
        { path: "lugWidthId", select: "label" },
        { path: "colorId", select: "name" },
      ])
      .lean(),
    ProductVariant.countDocuments(filter),
  ]);

  const waiting = await waitingCounts(variants.map((variant) => variant._id));
  const items = variants.map((variant) => ({
    variantId: variant._id,
    sku: variant.sku,
    product: variant.productId ? { _id: variant.productId._id, name: variant.productId.name } : null,
    option: [variant.colorId?.name, variant.optionLabel || variant.lugWidthId?.label].filter(Boolean).join(" · "),
    price: variant.price,
    stock: variant.stock,
    lowStockThreshold: variant.lowStockThreshold,
    isLowStock: variant.stock <= variant.lowStockThreshold,
    // Customers waiting for a back-in-stock email.
    waitingAlerts: waiting.get(String(variant._id)) ?? 0,
    isActive: variant.isActive,
  }));

  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const getHistory = async (variantId, { page = 1, limit = 20 }) => {
  if (!(await ProductVariant.exists({ _id: variantId }))) {
    throw new AppError("Variant not found", 404);
  }

  const filter = { variantId: new mongoose.Types.ObjectId(variantId) };

  const [items, total] = await Promise.all([
    InventoryTransaction.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate([
        { path: "performedBy", select: "name email" },
        { path: "referenceId", select: "orderNumber" },
      ])
      .lean(),
    InventoryTransaction.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

module.exports = {
  inventoryFilter,
  takeForOrder,
  restoreForOrder,
  adjustStock,
  listInventory,
  getHistory,
};
