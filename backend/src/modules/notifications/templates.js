const { formatRupees } = require("../../utils/money");
const { orderDeliveryEstimate, deliveryWindowText } = require("../shipping/delivery.service");

/**
 * WhatsApp order updates. Each event is one template that must be created
 * in WhatsApp Manager (category "Utility", language "en") with exactly this
 * body; {{1}}, {{2}}… are filled in from the order. The names are
 * `${WHATSAPP_TEMPLATE_PREFIX or "order_"}${event}`, e.g. order_placed.
 *
 * WhatsApp does not allow new lines in template values, so every value is
 * one line.
 */
const BODIES = {
  placed: "Hi {{1}}, thank you for your order {{2}} of {{3}} from Watch Strap Co. Expected delivery: {{4}}. We will message you when it ships. Track it here: {{5}}",
  shipped: "Hi {{1}}, your Watch Strap Co. order {{2}} has shipped. {{3}} Track it here: {{4}}",
  delivered: "Hi {{1}}, your Watch Strap Co. order {{2}} has been delivered. We hope you love it. Tell us how it fits: {{3}}",
  cancelled: "Hi {{1}}, your Watch Strap Co. order {{2}} has been cancelled. {{3}} Details: {{4}}",
  returned: "Hi {{1}}, we have received the return of your Watch Strap Co. order {{2}}. {{3}} Details: {{4}}",
};

const oneLine = (text, max = 300) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const firstName = (order) => oneLine(order.shippingAddress?.fullName).split(" ")[0] || "there";

/** The note the store wrote when it moved the order to this status, if any. */
const noteFor = (order, status) => {
  const entry = [...(order.statusHistory || [])].reverse().find((item) => item.status === status);
  return oneLine(entry?.note);
};

/** "Delhivery, tracking number 1234567890." when the parcel is booked (D43). */
const shipmentLine = (order) => {
  const { courier, awb } = order.shipment || {};
  if (!awb) return "";
  return oneLine(`${courier || "Courier"}, tracking number ${awb}.`);
};

/** The customer's order page: the account's, or Track order for a guest (D44). */
const orderPath = (order) =>
  order.guestEmail ? `/track-order?order=${encodeURIComponent(order.orderNumber)}` : `/account/orders/${order._id}`;

/** "Expected delivery between Tue, 17 Nov and Thu, 19 Nov." or "" (see delivery.service). */
const deliveryLine = (order) => {
  const estimate = orderDeliveryEstimate(order);
  return estimate ? `Expected delivery ${deliveryWindowText(estimate)}.` : "";
};

const refundLine = (order) =>
  order.paymentStatus === "refunded" ? `Your refund of ${formatRupees(order.total)} is on its way to your original payment method.` : "No payment was taken.";

/**
 * The template values for an event.
 * @param {object} order the order (lean)
 * @param {string} event one of ORDER_UPDATE_EVENTS
 * @param {(path: string) => string} link builds a storefront address
 */
const paramsFor = (order, event, link) => {
  const orderLink = link(orderPath(order));
  switch (event) {
    case "placed":
      return [firstName(order), order.orderNumber, formatRupees(order.total), deliveryLine(order).replace(/^Expected delivery /, "").replace(/\.$/, "") || "in a few days", orderLink];
    case "shipped":
      return [
        firstName(order),
        order.orderNumber,
        oneLine([shipmentLine(order) || noteFor(order, "shipped") || "It is on its way to you.", deliveryLine(order)].join(" ")),
        order.shipment?.trackingUrl || orderLink,
      ];
    case "delivered":
      return [firstName(order), order.orderNumber, orderLink];
    case "cancelled":
    case "returned":
      return [firstName(order), order.orderNumber, refundLine(order), orderLink];
    default:
      throw new Error(`No WhatsApp template for ${event}`);
  }
};

const templateName = (event) => `${process.env.WHATSAPP_TEMPLATE_PREFIX || "order_"}${event}`;

/** The body with its values filled in, as the customer reads it. */
const render = (event, params) => BODIES[event].replace(/\{\{(\d+)\}\}/g, (match, index) => params[Number(index) - 1] ?? "");

module.exports = { BODIES, paramsFor, templateName, render, shipmentLine, deliveryLine, orderPath, refundLine, firstName, noteFor };
