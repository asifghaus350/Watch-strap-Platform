const ProductVariant = require("../../models/ProductVariant");
const StockAlert = require("../../models/StockAlert");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { appUrl, sendEmail } = require("../email/mailer");
const { backInStockEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");

// Waiting alerts one email address can have at once.
const MAX_WAITING = 20;

const variantName = (variant) =>
  [variant.productId?.name, variant.colorId?.name, variant.optionLabel || variant.lugWidthId?.label].filter(Boolean).join(" · ");

const VARIANT_POPULATE = [
  { path: "productId", select: "name slug isActive" },
  { path: "colorId", select: "name" },
  { path: "lugWidthId", select: "label" },
];

/**
 * Asks to be emailed when a sold-out variant is back. Asking again for the
 * same variant and email is harmless (the existing alert is kept).
 */
const createAlert = async (userId, { variantId, email }) => {
  const variant = await ProductVariant.findOne({ _id: variantId, isActive: true }).populate(VARIANT_POPULATE).lean();
  if (!variant || variant.productId?.isActive === false) throw new AppError("Strap not found", 404);
  if (variant.stock > 0) throw new AppError("This strap is in stock. You can order it now.", 400);

  const user = userId ? await User.findById(userId).select("email").lean() : null;
  const address = email || user?.email;
  if (!address) throw new AppError("Enter the email to tell you on", 400);

  const existing = await StockAlert.findOne({ variantId, email: address, status: "waiting" }).lean();
  if (existing) return { alert: existing, created: false };

  if ((await StockAlert.countDocuments({ email: address, status: "waiting" })) >= MAX_WAITING) {
    throw new AppError(`You already have ${MAX_WAITING} alerts waiting. Remove some first.`, 400);
  }

  try {
    const alert = await StockAlert.create({ variantId, productId: variant.productId._id, userId: userId ?? null, email: address });
    return { alert: alert.toObject(), created: true };
  } catch (error) {
    // The same request twice at once: the other one saved it.
    if (error.code !== 11000) throw error;
    return { alert: await StockAlert.findOne({ variantId, email: address, status: "waiting" }).lean(), created: false };
  }
};

/** The signed-in customer's alerts, newest first, with the strap. */
const listMine = async (userId) => {
  const alerts = await StockAlert.find({ userId, status: { $ne: "cancelled" } })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate({ path: "variantId", select: "productId colorId lugWidthId optionLabel stock images", populate: VARIANT_POPULATE })
    .lean();
  return alerts
    .filter((alert) => alert.variantId?.productId)
    .map(({ variantId: variant, ...alert }) => ({
      _id: alert._id,
      status: alert.status,
      email: alert.email,
      createdAt: alert.createdAt,
      notifiedAt: alert.notifiedAt,
      variant: { _id: variant._id, name: variantName(variant), inStock: variant.stock > 0 },
      product: { name: variant.productId.name, slug: variant.productId.slug },
    }));
};

const cancelMine = async (userId, alertId) => {
  const alert = await StockAlert.findOneAndUpdate({ _id: alertId, userId, status: "waiting" }, { status: "cancelled" }, { returnDocument: "after" });
  if (!alert) throw new AppError("Alert not found", 404);
  return { _id: alert._id, status: alert.status };
};

/**
 * Emails everyone waiting for a variant, once it really has stock (checked
 * again here, so a change that was rolled back sends nothing). An email
 * that fails stays waiting for the next restock.
 *
 * @returns {Promise<number>} emails sent
 */
const notifyBackInStock = async (variantId) => {
  const variant = await ProductVariant.findOne({ _id: variantId, isActive: true, stock: { $gt: 0 } }).populate(VARIANT_POPULATE).lean();
  if (!variant || variant.productId?.isActive === false) return 0;

  const alerts = await StockAlert.find({ variantId, status: "waiting" }).lean();
  if (!alerts.length) return 0;

  const { storeName } = await getSettings();
  const url = appUrl(`/products/${variant.productId.slug}?variant=${variant._id}`);
  let sent = 0;
  for (const alert of alerts) {
    try {
      await sendEmail({ to: alert.email, ...backInStockEmail({ storeName, strap: variantName(variant), url }) });
      await StockAlert.updateOne({ _id: alert._id, status: "waiting" }, { status: "sent", notifiedAt: new Date() });
      sent += 1;
    } catch (error) {
      console.error("Could not send a back-in-stock email:", error.message);
    }
  }
  return sent;
};

// Sends in the background, after the stock change (and its transaction) has finished.
const pending = new Set();
const scheduleBackInStock = (variantId) => {
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(() => notifyBackInStock(variantId))
    .catch((error) => console.error("Back-in-stock alerts failed:", error.message))
    .finally(() => pending.delete(job));
  pending.add(job);
};

/** Waits for scheduled alerts (tests). */
const settleAlerts = () => Promise.all([...pending]);

/** Waiting alerts per variant, for the admin inventory list. */
const waitingCounts = async (variantIds) => {
  const rows = await StockAlert.aggregate([
    { $match: { variantId: { $in: variantIds }, status: "waiting" } },
    { $group: { _id: "$variantId", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
};

module.exports = { MAX_WAITING, createAlert, listMine, cancelMine, notifyBackInStock, scheduleBackInStock, settleAlerts, waitingCounts };
