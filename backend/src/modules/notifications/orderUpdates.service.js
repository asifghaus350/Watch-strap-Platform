const mongoose = require("mongoose");

const Notification = require("../../models/Notification");
const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { appUrl } = require("../email/mailer");
const whatsapp = require("./whatsapp");
const { paramsFor, render, templateName } = require("./templates");

/**
 * Order updates on WhatsApp, for customers who asked for them at checkout.
 *
 * Sent in the background after the change is saved, so a slow or failing
 * provider never delays or breaks an order. Each event goes out once per
 * order (unique index on Notification); a failed one can be sent again by
 * an admin.
 */

const pending = new Set();

/** Tests wait for background sends with this. */
const settleOrderUpdates = async () => {
  while (pending.size) await Promise.allSettled([...pending]);
};

/** Sends one stored notification and records the outcome. */
const send = async (notification, order) => {
  const params = paramsFor(order, notification.event, appUrl);
  notification.text = render(notification.event, params);
  notification.attempts += 1;
  try {
    const result = await whatsapp.sendTemplate({ to: notification.to, template: templateName(notification.event), params, text: notification.text });
    notification.status = result.status;
    notification.providerMessageId = result.providerMessageId ?? null;
    notification.error = null;
    if (result.status === "sent") notification.sentAt = new Date();
  } catch (error) {
    notification.status = "failed";
    notification.error = String(error.message || error).slice(0, 300);
  }
  await notification.save();
  return notification;
};

const deliver = async (orderId, event) => {
  // The database closed meanwhile (end of a script or a test run).
  if (mongoose.connection.readyState !== 1) return null;
  const order = await Order.findById(orderId).lean();
  const to = order?.whatsapp?.phone;
  if (!to) return null;

  let notification;
  try {
    notification = await Notification.create({ orderId, event, to });
  } catch (error) {
    // Already sent (or being sent) for this order.
    if (error.code === 11000) return null;
    throw error;
  }
  return send(notification, order);
};

/**
 * Queues an update for an order event. Never throws: a problem is logged
 * and stored on the notification.
 * @param {string} orderId
 * @param {"placed" | "shipped" | "delivered" | "cancelled" | "returned"} event
 */
const notifyOrder = (orderId, event) => {
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(() => deliver(orderId, event))
    .catch((error) => console.error(`[whatsapp] Could not send "${event}" for order ${orderId}: ${error.message}`))
    .finally(() => pending.delete(job));
  pending.add(job);
};

/** The updates of an order, oldest first. Errors are for admins only. */
const updatesFor = async (orderId, { withErrors = false } = {}) => {
  const rows = await Notification.find({ orderId }).sort({ createdAt: 1 }).lean();
  return rows.map((row) => ({
    _id: row._id,
    event: row.event,
    status: row.status,
    to: row.to,
    sentAt: row.sentAt,
    createdAt: row.createdAt,
    attempts: row.attempts,
    ...(withErrors ? { error: row.error, text: row.text } : {}),
  }));
};

/** Admin: send a failed (or not sent) update again, now. */
const resend = async (orderId, event) => {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new AppError("Order not found", 404);
  if (!order.whatsapp?.phone) throw new AppError("WhatsApp updates are turned off for this order", 400);

  const notification = await Notification.findOne({ orderId, event });
  if (!notification) throw new AppError("This update was never due for this order", 404);
  if (!["failed", "skipped"].includes(notification.status)) throw new AppError("This update has already gone out", 400);

  notification.to = order.whatsapp.phone;
  return send(notification, order);
};

module.exports = { notifyOrder, settleOrderUpdates, updatesFor, resend, canSendWhatsApp: whatsapp.canSendWhatsApp };
