const ReturnRequest = require("../../models/ReturnRequest");
const CreditNote = require("../../models/CreditNote");
const { OPEN_RETURN_STATUSES } = require("../../constants/enums");

/**
 * Which items of an order may still be returned, and until when. Kept apart
 * from return.service so the order service can show it without loading the
 * return flow (which itself uses the order service).
 *
 * Windows by kind (M11 Part 4), counted from delivery: straps and new
 * watches in days, vintage pieces in hours. A window of 0 means no returns.
 */
const policyOf = (item) => (item.kind === "watch" ? (item.condition === "vintage" ? "vintage" : "watch") : "strap");

const windowHours = (policy, settings) =>
  policy === "vintage" ? settings.returnHoursVintage : (policy === "watch" ? settings.returnDaysWatch : settings.returnDaysStrap) * 24;

/** When the order was delivered (its last "delivered" step), or null. */
const deliveredAt = (order) => {
  const event = [...(order.statusHistory || [])].reverse().find((entry) => entry.status === "delivered");
  return event ? new Date(event.at) : null;
};

/**
 * Every line that can be asked back: not a free gift, units left that have
 * not come back yet. `open` is false once its window has closed.
 */
const returnableLines = (order, settings, now = new Date()) => {
  const delivered = deliveredAt(order);
  if (!delivered || order.orderStatus !== "delivered") return [];
  return order.items
    .map((item, index) => {
      const policy = policyOf(item);
      const hours = windowHours(policy, settings);
      const until = hours > 0 ? new Date(delivered.getTime() + hours * 60 * 60 * 1000) : null;
      return {
        index,
        variantId: item.variantId,
        productName: item.productName,
        variantName: item.variantName,
        sku: item.sku,
        image: item.image,
        kind: item.kind,
        condition: item.condition,
        policy,
        left: item.quantity - (item.returnedQuantity || 0),
        until,
        open: Boolean(until && until > now),
        isGift: item.isGift,
      };
    })
    .filter((line) => !line.isGift && line.left > 0)
    .map(({ isGift, ...line }) => line);
};

/** What the customer sees of a request: no staff ids. */
const forCustomer = (request) => ({
  _id: request._id,
  returnNumber: request.returnNumber,
  orderId: request.orderId,
  orderNumber: request.orderNumber,
  items: request.items,
  reason: request.reason,
  details: request.details,
  images: request.images,
  status: request.status,
  staffMessage: request.staffMessage,
  refundAmount: request.refundAmount,
  wholeOrder: request.wholeOrder,
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
  history: (request.history || []).map(({ status, at, note }) => ({ status, at, note })),
  creditNoteNumber: request.creditNoteNumber ?? null,
});

/**
 * For the order page: the order's return requests and, for the customer,
 * which lines can still be asked back. A new request waits until the open
 * one is decided and closed.
 */
const returnsForOrder = async (order, settings, { customer }) => {
  const found = await ReturnRequest.find({ orderId: order._id }).sort({ createdAt: -1 }).lean();
  // Each completed return's GST credit note number (E51), when issued.
  const notes = found.length ? await CreditNote.find({ orderId: order._id, number: { $exists: true } }).select("returnId number").lean() : [];
  const requests = found.map((request) => ({ ...request, creditNoteNumber: notes.find((note) => String(note.returnId) === String(request._id))?.number ?? null }));
  const openRequest = requests.find((request) => OPEN_RETURN_STATUSES.includes(request.status));
  const lines = customer ? returnableLines(order, settings).filter((line) => line.open) : [];
  return {
    returns: requests.map((request) => (customer ? forCustomer(request) : { ...request, __v: undefined })),
    returnable: openRequest ? [] : lines,
    canRequestReturn: !openRequest && lines.length > 0,
  };
};

module.exports = { policyOf, windowHours, deliveredAt, returnableLines, forCustomer, returnsForOrder };
