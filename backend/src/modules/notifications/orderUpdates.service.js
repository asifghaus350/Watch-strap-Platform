const mongoose = require("mongoose");
const staffAlerts = require("./staffAlerts.service");

const Notification = require("../../models/Notification");
const Order = require("../../models/Order");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { appUrl, sendEmail } = require("../email/mailer");
const { orderUpdateEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");
const { formatRupees } = require("../../utils/money");
const whatsapp = require("./whatsapp");
const sms = require("./sms");
const { paramsFor, render, templateName, shipmentLine, deliveryLine, orderPath, refundLine, firstName, noteFor } = require("./templates");

/**
 * Order updates (placed, shipped, delivered, cancelled, returned) on every
 * channel the customer can be reached on:
 * - WhatsApp, for customers who asked for it at checkout;
 * - email, to the account's email or a guest's checkout email (D43);
 * - SMS to the delivery phone, when an SMS provider is set up and the
 *   customer did not choose WhatsApp (D43).
 *
 * Sent in the background after the change is saved, so a slow or failing
 * provider never delays or breaks an order. Each event goes out once per
 * order and channel (unique index on Notification); a failed one can be
 * sent again by staff.
 */

const pending = new Set();

/** Tests wait for background sends with this. */
const settleOrderUpdates = async () => {
  while (pending.size) await Promise.allSettled([...pending]);
};

const itemsLine = (order) =>
  order.items
    .map((item) => `${item.productName}${item.variantName ? ` (${item.variantName})` : ""} × ${item.quantity}${item.isGift ? " (free gift)" : ""}`)
    .join(", ");

/** The sentences of an order email, after "Hi <name>,". */
/** Watches (M11 Part 4): the warranty rides on the GST invoice and the serial number. */
const warrantyLine = (order, event) => {
  const watches = order.items.filter((item) => item.kind === "watch" && !item.isGift);
  if (!watches.length) return null;
  const vintage = watches.some((item) => item.condition === "vintage");
  const fresh = watches.some((item) => item.condition !== "vintage");
  const cover = [fresh ? "your new watch carries the official brand warranty" : null, vintage ? "your vintage piece carries our own movement warranty" : null].filter(Boolean).join(", and ");
  return event === "placed"
    ? `About the warranty: ${cover}. Your GST invoice, the proof of purchase, can be downloaded from your order page once the order is confirmed.`
    : `Keep your GST invoice (on your order page): with the watch's serial number, it is your warranty proof.`;
};

const emailLines = (order, event) => {
  const number = order.orderNumber;
  switch (event) {
    case "placed":
      return [
        `Thank you for order ${number}: ${itemsLine(order)}.`,
        order.paymentStatus === "paid" || order.paymentMethod !== "cod"
          ? `Total ${formatRupees(order.total)}, paid online.`
          : `Total ${formatRupees(order.total)}, to pay in cash or by UPI when it arrives.`,
        deliveryLine(order),
        warrantyLine(order, event),
        "We will email you again when it ships.",
      ].filter(Boolean);
    case "shipped":
      return [
        `Order ${number} has shipped.`,
        shipmentLine(order) || noteFor(order, "shipped") || "It is on its way to you.",
        deliveryLine(order),
        warrantyLine(order, event),
      ].filter(Boolean);
    case "delivered":
      return [
        `Order ${number} has been delivered. We hope you love it.`,
        order.guestEmail ? "Something not right? Reply to this email." : "Tell us how it fits: you can review each strap from your order page.",
      ];
    case "cancelled":
      return [`Order ${number} has been cancelled.`, refundLine(order)];
    case "returned":
      return [`We have received the return of order ${number}.`, refundLine(order)];
    default:
      return [];
  }
};

/** Where an update goes on each channel, or null when that channel does not apply. */
const recipients = async (order) => {
  const owner = order.guestEmail ? null : await User.findById(order.userId).select("email").lean();
  return {
    whatsapp: order.whatsapp?.phone || null,
    email: order.guestEmail || owner?.email || null,
    sms: !order.whatsapp?.phone && sms.canSendOrderSms() ? order.shippingAddress.phone : null,
  };
};

const SENDERS = {
  whatsapp: async (notification, order) => {
    const params = paramsFor(order, notification.event, appUrl);
    notification.text = render(notification.event, params);
    return whatsapp.sendTemplate({ to: notification.to, template: templateName(notification.event), params, text: notification.text });
  },
  email: async (notification, order) => {
    const { storeName } = await getSettings();
    const event = notification.event;
    const url = event === "shipped" && order.shipment?.trackingUrl ? order.shipment.trackingUrl : appUrl(orderPath(order));
    const email = orderUpdateEmail({ storeName, event, orderNumber: order.orderNumber, name: firstName(order), lines: emailLines(order, event), url });
    notification.text = email.subject;
    const { sent } = await sendEmail({ to: notification.to, ...email });
    return { status: sent ? "sent" : "logged" };
  },
  sms: async (notification, order) => {
    const params = paramsFor(order, notification.event, appUrl);
    notification.text = render(notification.event, params);
    return sms.sendOrderSms({ to: notification.to, event: notification.event, params, text: notification.text });
  },
};

/** Sends one stored notification and records the outcome. */
const send = async (notification, order) => {
  notification.attempts += 1;
  try {
    const result = await SENDERS[notification.channel](notification, order);
    notification.status = result.status;
    notification.providerMessageId = result.providerMessageId ?? null;
    notification.error = null;
    if (result.status === "sent") notification.sentAt = new Date();
  } catch (error) {
    // Email not set up in production (503) is "not sent", not an error to retry blindly.
    notification.status = error.statusCode === 503 ? "skipped" : "failed";
    notification.error = String(error.message || error).slice(0, 300);
  }
  await notification.save();
  return notification;
};

const deliverOn = async (channel, to, order, event) => {
  let notification;
  try {
    notification = await Notification.create({ orderId: order._id, channel, event, to });
  } catch (error) {
    // Already sent (or being sent) for this order on this channel.
    if (error.code === 11000) return null;
    throw error;
  }
  return send(notification, order);
};

const deliver = async (orderId, event) => {
  // The database closed meanwhile (end of a script or a test run).
  if (mongoose.connection.readyState !== 1) return [];
  const order = await Order.findById(orderId).lean();
  if (!order) return [];

  const to = await recipients(order);
  const results = [];
  for (const channel of Object.keys(SENDERS)) {
    if (!to[channel]) continue;
    try {
      results.push(await deliverOn(channel, to[channel], order, event));
    } catch (error) {
      console.error(`[order updates] Could not send "${event}" by ${channel} for order ${orderId}: ${error.message}`);
    }
  }
  return results;
};

/**
 * Queues the updates for an order event. Never throws: a problem is logged
 * and stored on the notification.
 * @param {string} orderId
 * @param {"placed" | "shipped" | "delivered" | "cancelled" | "returned"} event
 */
const notifyOrder = (orderId, event) => {
  // The store team hears about every new order too.
  if (event === "placed") staffAlerts.alertNewOrder(orderId);
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(() => deliver(orderId, event))
    .catch((error) => console.error(`[order updates] Could not send "${event}" for order ${orderId}: ${error.message}`))
    .finally(() => pending.delete(job));
  pending.add(job);
};

/** The updates of an order, oldest first. Errors are for staff only. */
const updatesFor = async (orderId, { withErrors = false } = {}) => {
  const rows = await Notification.find({ orderId }).sort({ createdAt: 1, _id: 1 }).lean();
  return rows.map((row) => ({
    _id: row._id,
    channel: row.channel,
    event: row.event,
    status: row.status,
    to: row.to,
    sentAt: row.sentAt,
    createdAt: row.createdAt,
    attempts: row.attempts,
    ...(withErrors ? { error: row.error, text: row.text } : {}),
  }));
};

/** Staff: send a failed (or not sent) update again, now. */
const resend = async (orderId, event, channel = "whatsapp") => {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new AppError("Order not found", 404);

  const to = (await recipients(order))[channel];
  if (!to) {
    throw new AppError(channel === "whatsapp" ? "WhatsApp updates are turned off for this order" : `This order has no ${channel === "email" ? "email address" : "SMS number"} to send to`, 400);
  }

  const notification = await Notification.findOne({ orderId, channel, event });
  if (!notification) throw new AppError("This update was never due for this order", 404);
  if (!["failed", "skipped"].includes(notification.status)) throw new AppError("This update has already gone out", 400);

  notification.to = to;
  return send(notification, order);
};

module.exports = { notifyOrder, settleOrderUpdates, updatesFor, resend, canSendWhatsApp: whatsapp.canSendWhatsApp };
