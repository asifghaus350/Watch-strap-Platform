const Order = require("../../models/Order");
const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const { getSettings } = require("../settings/settings.service");
const { appUrl, canSendEmail, sendEmail } = require("../email/mailer");
const { newOrderAlertEmail, lowStockAlertEmail, newReturnAlertEmail } = require("../email/templates");
const { formatRupees } = require("../../utils/money");

/**
 * Alerts for the store team (admin dashboard, item 1 and 2): an email for
 * every new order, and one when a product's stock falls to its low-stock
 * level. They go to Store settings' alert email (else the support email),
 * each can be switched off there, and they run in the background so a slow
 * mail server never holds up a checkout. Tests call `settleStaffAlerts()`.
 */
const pending = new Set();

const settleStaffAlerts = async () => {
  while (pending.size) await Promise.allSettled([...pending]);
};

const inBackground = (label, work) => {
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(work)
    .catch((error) => console.error(`[staff alerts] ${label}: ${error.message}`))
    .finally(() => pending.delete(job));
  pending.add(job);
};

/** Where alerts go, or null when they are switched off or no email can be sent. */
const recipient = async (switchName) => {
  const settings = await getSettings();
  if (!settings[switchName] || !canSendEmail()) return null;
  const to = settings.alertEmail || settings.supportEmail;
  return to ? { to, storeName: settings.storeName } : null;
};

const PAYMENT_WORDS = { cod: "Cash on delivery", mock: "Paid online" };

/** A new order counts as placed (COD at checkout, online once paid). Sent once per order. */
const alertNewOrder = (orderId) =>
  inBackground(`new order ${orderId}`, async () => {
    const target = await recipient("alertNewOrders");
    if (!target) return;
    // Claimed first, so a retried event or a second server never sends it twice.
    const order = await Order.findOneAndUpdate(
      { _id: orderId, staffAlertedAt: null },
      { $set: { staffAlertedAt: new Date() } },
      { returnDocument: "after" }
    ).lean();
    if (!order) return;

    const items = order.items.map(
      (item) => `${item.quantity} × ${item.productName}${item.variantName ? ` (${item.variantName})` : ""}${item.isGift ? " · free gift" : ""}`
    );
    const address = order.shippingAddress || {};
    await sendEmail({
      to: target.to,
      ...newOrderAlertEmail({
        storeName: target.storeName,
        orderNumber: order.orderNumber,
        customer: address.fullName || "A customer",
        place: [address.city, address.state].filter(Boolean).join(", "),
        total: formatRupees(order.total),
        payment: PAYMENT_WORDS[order.paymentMethod] || order.paymentMethod,
        items,
        hasWatch: order.items.some((item) => item.kind === "watch"),
        url: appUrl(`/admin/orders/${order._id}`),
      }),
    });
  });

/**
 * Stock went from above a variant's low-stock level to at or below it. A
 * vintage watch (one piece, level 0) is left out: selling it is not "low".
 */
const alertLowStock = (variantId, previousStock, newStock) =>
  inBackground(`low stock ${variantId}`, async () => {
    const variant = await ProductVariant.findById(variantId).select("productId sku stock lowStockThreshold productKind optionLabel").lean();
    if (!variant || !(previousStock > variant.lowStockThreshold && newStock <= variant.lowStockThreshold)) return;
    const product = await Product.findById(variant.productId).select("name kind condition").lean();
    if (!product || product.condition === "vintage") return;

    const target = await recipient("alertLowStock");
    if (!target) return;
    await sendEmail({
      to: target.to,
      ...lowStockAlertEmail({
        storeName: target.storeName,
        product: product.name,
        sku: variant.sku,
        stock: newStock,
        threshold: variant.lowStockThreshold,
        url: appUrl(`/admin/inventory?search=${encodeURIComponent(variant.sku)}`),
      }),
    });
  });

/** A customer asked to return items (customer item 6): sent with the new-order alerts. */
const alertNewReturn = (returnId) =>
  inBackground(`return ${returnId}`, async () => {
    const target = await recipient("alertNewOrders");
    if (!target) return;
    // Required here: the return model is not needed by the other alerts.
    const ReturnRequest = require("../../models/ReturnRequest");
    const { REASON_WORDS } = require("../returns/return.service");
    const request = await ReturnRequest.findById(returnId).lean();
    if (!request) return;
    const order = await Order.findById(request.orderId).select("shippingAddress").lean();
    await sendEmail({
      to: target.to,
      ...newReturnAlertEmail({
        storeName: target.storeName,
        returnNumber: request.returnNumber,
        orderNumber: request.orderNumber,
        customer: order?.shippingAddress?.fullName || "A customer",
        reason: REASON_WORDS[request.reason] || request.reason,
        items: request.items.map((item) => `${item.quantity} × ${item.productName}${item.variantName ? ` (${item.variantName})` : ""}`),
        details: request.details,
        url: appUrl(`/admin/returns/${request._id}`),
      }),
    });
  });

module.exports = { alertNewOrder, alertLowStock, alertNewReturn, settleStaffAlerts };
