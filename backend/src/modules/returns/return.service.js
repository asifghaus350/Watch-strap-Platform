const Counter = require("../../models/Counter");
const Order = require("../../models/Order");
const Payment = require("../../models/Payment");
const Product = require("../../models/Product");
const ReturnRequest = require("../../models/ReturnRequest");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const inventoryService = require("../inventory/inventory.service");
const razorpay = require("../payments/razorpay");
const staffAlerts = require("../notifications/staffAlerts.service");
const { OPEN_RETURN_STATUSES, RETURN_STATUSES, VINTAGE_RETURN_REASONS } = require("../../constants/enums");
const { runAtomic } = require("../../utils/atomic");
const { escapeRegex } = require("../../utils/regex");
const { formatRupees } = require("../../utils/money");
const { datePart } = require("../orders/orderNumber");
const { appUrl, sendEmail } = require("../email/mailer");
const { returnUpdateEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");
const { forCustomer, returnableLines } = require("./returnInfo");
const CreditNote = require("../../models/CreditNote");
const creditNotes = require("../orders/creditNote.service");

/**
 * Return requests (customer item 6). The customer picks the items of a
 * delivered order still inside their return window; the team approves or
 * rejects; once the parcel is back they complete it:
 * - every unit of the order comes back: the order itself moves to
 *   "returned" (stock, sold counts and the full refund, as before)
 * - only some: those units go back into stock and the amount the team
 *   confirms is refunded (through Razorpay for a Razorpay payment, by hand
 *   for cash on delivery), kept on the order as refundedAmount
 */

// Loaded when needed: the order service shows return info through returnInfo.js.
const orderService = () => require("../orders/order.service");

const REASON_WORDS = {
  damaged: "Arrived damaged",
  wrong_item: "Wrong item sent",
  not_as_described: "Not as described",
  does_not_fit: "Does not fit my watch",
  changed_mind: "Changed my mind",
  other: "Other",
};

const increment = (key) =>
  Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 }, $set: { lastUsedAt: new Date() } }, { upsert: true, returnDocument: "after" }).lean();

/** RR-YYMMDD-NNNN, numbered from 1 each day in Indian time. */
const nextReturnNumber = async (date = new Date()) => {
  const day = datePart(date);
  let counter;
  try {
    counter = await increment(`return-${day}`);
  } catch (error) {
    // Two first requests of the day can race to create the counter.
    if (error.code !== 11000) throw error;
    counter = await increment(`return-${day}`);
  }
  return `RR-${day}-${String(counter.seq).padStart(4, "0")}`;
};

/** Who to write to about an order: the account's email, or the guest's. */
const contactOf = async (order) => {
  const user = await User.findById(order.userId).select("name email").lean();
  return {
    email: order.guestEmail || user?.email || null,
    name: (user?.name && !order.guestEmail ? user.name : order.shippingAddress?.fullName)?.split(" ")[0] || "there",
    orderPath: order.guestEmail ? `/order/${order._id}` : `/account/orders/${order._id}`,
  };
};

/** Emails the customer without ever failing the step that sends it. */
const tellCustomer = async (request, order, event, lines) => {
  try {
    const contact = await contactOf(order);
    if (!contact.email) return;
    const { storeName } = await getSettings();
    await sendEmail({
      to: contact.email,
      ...returnUpdateEmail({ storeName, event, returnNumber: request.returnNumber, orderNumber: order.orderNumber, name: contact.name, lines, url: appUrl(contact.orderPath) }),
    });
  } catch (error) {
    console.error(`[returns] Could not email about ${request.returnNumber}: ${error.message}`);
  }
};

const itemWords = (items) => items.map((item) => `${item.quantity} × ${item.productName}${item.variantName ? ` (${item.variantName})` : ""}`);

/* ---------- Customer ---------- */

/**
 * The customer (or the guest link's holder) asks to return items of their
 * delivered order: `items` is [{ index, quantity }] over order.items.
 */
const requestReturn = async (orderId, { items, reason, details, images }, user) => {
  const order = await Order.findOne({ _id: orderId, userId: user.userId });
  if (!order) throw new AppError("Order not found", 404);
  if (order.orderStatus !== "delivered") throw new AppError("A return can be asked for once the order is delivered", 400);

  const open = await ReturnRequest.findOne({ orderId: order._id, status: { $in: OPEN_RETURN_STATUSES } }).select("returnNumber").lean();
  if (open) throw new AppError(`This order already has a return request (${open.returnNumber}). Wait for it to close first.`, 409);

  const lines = returnableLines(order, await getSettings());
  const seen = new Set();
  const chosen = items.map(({ index, quantity }) => {
    if (seen.has(index)) throw new AppError("Each item can be listed once", 400);
    seen.add(index);
    const item = order.items[index];
    const line = lines.find((entry) => entry.index === index);
    if (!item || item.isGift) throw new AppError(`Line ${index + 1} cannot be returned`, 400);
    if (!line) throw new AppError(`${item.productName} has already come back`, 400);
    if (!line.open) throw new AppError(`The return window for ${item.productName} has closed`, 400);
    if (quantity > line.left) throw new AppError(`${item.productName}: you can return up to ${line.left}`, 400);
    if (line.policy === "vintage" && !VINTAGE_RETURN_REASONS.includes(reason)) {
      throw new AppError(`${item.productName} is a vintage piece: it can come back only if it arrived damaged, is the wrong item or is not as described`, 400);
    }
    const { policy, left, until, open: isOpen, ...copy } = line;
    return { ...copy, quantity };
  });

  let request;
  try {
    request = await ReturnRequest.create({
      returnNumber: await nextReturnNumber(),
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: order.userId,
      items: chosen,
      reason,
      details: details || "",
      images: images || [],
      history: [{ status: "requested", by: user.userId, note: details ? details.slice(0, 500) : undefined }],
    });
  } catch (error) {
    // Two requests sent at once: the open-request index keeps only one.
    if (error.code === 11000 && error.keyPattern?.orderId) throw new AppError("This order already has a return request", 409);
    throw error;
  }

  await tellCustomer(request, order, "requested", [
    `We have your request ${request.returnNumber} to return from order ${order.orderNumber}:`,
    ...itemWords(chosen),
    "Our team checks it within one working day and tells you how to send it back. Please do not post anything before that.",
  ]);
  staffAlerts.alertNewReturn(request._id);
  return forCustomer(request.toObject());
};

/** The customer withdraws a request the team has not decided yet. */
const cancelReturn = async (orderId, returnId, user) => {
  const request = await ReturnRequest.findOneAndUpdate(
    { _id: returnId, orderId, userId: user.userId, status: "requested" },
    { $set: { status: "cancelled" }, $push: { history: { status: "cancelled", by: user.userId, note: "Withdrawn by the customer" } } },
    { returnDocument: "after" }
  ).lean();
  if (!request) {
    const exists = await ReturnRequest.exists({ _id: returnId, orderId, userId: user.userId });
    throw new AppError(exists ? "Only a request the team has not answered yet can be withdrawn" : "Return request not found", exists ? 400 : 404);
  }
  return forCustomer(request);
};

/* ---------- Staff ---------- */

const RETURN_SEARCH = /^(rr|ws)-?\d/i;

/** Staff list: newest first, by status, with a count per status for the tabs. */
const listReturns = async ({ status, search, page = 1, limit = 20 }) => {
  const filter = {};
  if (search) {
    const text = search.trim();
    filter.$or = RETURN_SEARCH.test(text)
      ? [{ returnNumber: new RegExp(`^${escapeRegex(text.toUpperCase())}`) }, { orderNumber: new RegExp(`^${escapeRegex(text.toUpperCase())}`) }]
      : [{ userId: { $in: await User.find({ $or: [{ name: new RegExp(escapeRegex(text), "i") }, { email: new RegExp(escapeRegex(text), "i") }] }).distinct("_id") } }];
  }
  const listFilter = status ? { ...filter, status } : filter;
  const [rows, total, counts] = await Promise.all([
    ReturnRequest.find(listFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: "userId", select: "name email phone isGuest" })
      .lean(),
    ReturnRequest.countDocuments(listFilter),
    ReturnRequest.aggregate([{ $match: filter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    items: rows.map((row) => ({
      _id: row._id,
      returnNumber: row.returnNumber,
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      status: row.status,
      reason: row.reason,
      units: row.items.reduce((sum, item) => sum + item.quantity, 0),
      preview: row.items.slice(0, 3).map((item) => ({ productName: item.productName, image: item.image })),
      customer: row.userId ? { _id: row.userId._id, name: row.userId.name, email: row.userId.email, isGuest: Boolean(row.userId.isGuest) } : null,
      refundAmount: row.refundAmount,
      createdAt: row.createdAt,
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      statusCounts: Object.fromEntries(RETURN_STATUSES.map((name) => [name, counts.find((row) => row._id === name)?.count ?? 0])),
    },
  };
};

/** Does this request take back every unit still with the customer (so the whole order returns)? */
const coversWholeOrder = (order, request) =>
  !(order.refundedAmount > 0) &&
  order.items.every((item, index) => {
    if (item.isGift) return true;
    const asked = request.items.find((entry) => entry.index === index)?.quantity ?? 0;
    return (item.returnedQuantity || 0) === 0 && asked === item.quantity;
  });

/**
 * What the team would refund for only these items: their share of what
 * was paid for the goods (after offers and the coupon, without delivery).
 */
const suggestedRefund = (order, request) => {
  const goods = order.items.filter((item) => !item.isGift).reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const asked = request.items.reduce((sum, entry) => sum + order.items[entry.index].unitPrice * entry.quantity, 0);
  const paidForGoods = Math.max(0, order.total - order.shippingFee);
  // Rounded to whole rupees, like the prices.
  const share = goods ? Math.round((paidForGoods * asked) / goods / 100) * 100 : 0;
  return Math.min(share, order.total - (order.refundedAmount || 0));
};

const isPaid = (order) => order.paymentStatus === "paid";

/** Staff: one request with its order, and what completing it would do. */
const getReturn = async (id) => {
  const request = await ReturnRequest.findById(id)
    .populate({ path: "userId", select: "name email phone isGuest" })
    .populate({ path: "history.by", select: "name role" })
    .lean();
  if (!request) throw new AppError("Return request not found", 404);
  const order = await Order.findById(request.orderId).lean();
  const payment = order ? await Payment.findOne({ orderId: order._id }).select("provider status").lean() : null;
  const whole = order ? coversWholeOrder(order, request) : false;
  if (order?.guestEmail && request.userId) request.userId.email = order.guestEmail;
  const creditNote = await CreditNote.findOne({ returnId: request._id, number: { $exists: true } }).select("number issuedAt").lean();
  return {
    ...request,
    // The GST credit note (E51), once issued.
    creditNote: creditNote ? { number: creditNote.number, issuedAt: creditNote.issuedAt } : null,
    customer: request.userId,
    userId: request.userId?._id ?? null,
    order: order && {
      _id: order._id,
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      total: order.total,
      shippingFee: order.shippingFee,
      refundedAmount: order.refundedAmount || 0,
      shippingAddress: order.shippingAddress,
      items: order.items.map((item, index) => ({ index, productName: item.productName, variantName: item.variantName, sku: item.sku, quantity: item.quantity, returnedQuantity: item.returnedQuantity || 0, unitPrice: item.unitPrice, isGift: item.isGift })),
    },
    completion: order && {
      wholeOrder: whole,
      // A whole return refunds what was paid, delivery included; nothing for an unpaid order.
      refund: whole ? (isPaid(order) ? order.total : 0) : isPaid(order) ? suggestedRefund(order, request) : 0,
      maxRefund: isPaid(order) ? order.total - (order.refundedAmount || 0) : 0,
      byRazorpay: isPaid(order) && payment?.provider === "razorpay",
    },
  };
};

/** Moves a request on only from the status we expect, so two staff cannot both decide it. */
const moveRequest = async (id, from, to, { by, note, set = {} }) => {
  const request = await ReturnRequest.findOneAndUpdate(
    { _id: id, status: { $in: from } },
    { $set: { status: to, ...set }, $push: { history: { status: to, by, note } } },
    { returnDocument: "after" }
  );
  if (!request) {
    const current = await ReturnRequest.findById(id).select("status").lean();
    if (!current) throw new AppError("Return request not found", 404);
    throw new AppError(`This request is ${current.status}: it cannot be ${to === "approved" ? "approved" : to} now`, 400);
  }
  return request;
};

/** Staff: agree to the return; `message` tells the customer how to send it back. */
const approveReturn = async (id, { message }, staff) => {
  const request = await moveRequest(id, ["requested"], "approved", { by: staff.userId, note: message, set: { staffMessage: message || "" } });
  const order = await Order.findById(request.orderId).lean();
  await tellCustomer(request, order, "approved", [
    `Your return ${request.returnNumber} (order ${order.orderNumber}) is approved:`,
    ...itemWords(request.items),
    message || "Pack the items safely with everything they came with. We will tell you how to send them back.",
    "Your refund follows once the parcel reaches us and we have checked it.",
  ]);
  return getReturn(id);
};

/** Staff: refuse the request (or stop an approved one), with the reason the customer sees. */
const rejectReturn = async (id, { message }, staff) => {
  const request = await moveRequest(id, ["requested", "approved"], "rejected", { by: staff.userId, note: message, set: { staffMessage: message } });
  const order = await Order.findById(request.orderId).lean();
  await tellCustomer(request, order, "rejected", [
    `We cannot accept your return ${request.returnNumber} (order ${order.orderNumber}).`,
    message,
    "If you think this is a mistake, reply to this email or write to us through the contact page.",
  ]);
  return getReturn(id);
};

/** Partial return: these units back into stock and the refund, all or nothing. */
const completePartially = async (order, request, { refundAmount, note }, staff, payment) =>
  runAtomic(async ({ onRollback }) => {
    const claimed = await ReturnRequest.updateOne({ _id: request._id, status: "approved" }, { $set: { status: "completed" } });
    if (!claimed.modifiedCount) throw new AppError("This request was just updated by someone else. Refresh and try again.", 409);
    onRollback(() => ReturnRequest.updateOne({ _id: request._id }, { $set: { status: "approved" } }));

    for (const entry of request.items) {
      const item = order.items[entry.index];
      const path = `items.${entry.index}.returnedQuantity`;
      const before = item.returnedQuantity || 0;
      if (before + entry.quantity > item.quantity) throw new AppError(`${item.productName} has already come back`, 409);
      // Only from the count we read (older orders have no count yet), so two completions cannot both count.
      const counted = await Order.updateOne(
        { _id: order._id, orderStatus: "delivered", [path]: before ? before : { $in: [0, null] } },
        { $inc: { [path]: entry.quantity } }
      );
      if (!counted.modifiedCount) throw new AppError(`${item.productName} has already come back`, 409);
      onRollback(() => Order.updateOne({ _id: order._id }, { $inc: { [path]: -entry.quantity } }));

      await inventoryService.restoreForOrder(
        { variantId: item.variantId, quantity: entry.quantity, type: "return", orderId: order._id, performedBy: staff.userId, reason: `Return ${request.returnNumber} (order ${order.orderNumber})` },
        onRollback
      );
      await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: -entry.quantity } });
      onRollback(() => Product.updateOne({ _id: item.productId }, { $inc: { soldCount: entry.quantity } }));
    }

    if (refundAmount > 0) {
      const refunded = await Order.updateOne(
        { _id: order._id, $expr: { $lte: [{ $add: [{ $ifNull: ["$refundedAmount", 0] }, refundAmount] }, "$total"] } },
        { $inc: { refundedAmount: refundAmount } }
      );
      if (!refunded.modifiedCount) throw new AppError("The refund would be more than the order's total", 400);
      onRollback(() => Order.updateOne({ _id: order._id }, { $inc: { refundedAmount: -refundAmount } }));
    }

    // Last, so nothing after it can undo the return while the money is on its way back.
    let refundId = null;
    if (refundAmount > 0 && payment?.provider === "razorpay" && payment.transactionId) {
      refundId = await razorpay.refund({ gatewayPaymentId: payment.transactionId, amount: refundAmount, note: `Return ${request.returnNumber}` });
    }
    await ReturnRequest.updateOne(
      { _id: request._id },
      {
        $set: { refundAmount, refundNote: note || "", refundId, wholeOrder: false },
        $push: { history: { status: "completed", by: staff.userId, note: note || undefined } },
      }
    );
  });

/**
 * Staff: the parcel is back and checked. Puts the stock back and refunds:
 * the whole order through its own "returned" step, or only these items
 * with `refundAmount` (paise; up to what is left of the order's total).
 */
const completeReturn = async (id, { refundAmount, note }, staff) => {
  const request = await ReturnRequest.findById(id);
  if (!request) throw new AppError("Return request not found", 404);
  if (request.status !== "approved") throw new AppError(`This request is ${request.status}: approve it before completing it`, 400);
  const order = await Order.findById(request.orderId);
  if (!order || order.orderStatus !== "delivered") throw new AppError(`Order ${request.orderNumber} is ${order?.orderStatus ?? "missing"}: it cannot take a return now`, 400);

  const payment = await Payment.findOne({ orderId: order._id }).lean();
  const words = note ? [note] : [];

  if (coversWholeOrder(order, request)) {
    const refund = isPaid(order) ? order.total : 0;
    // Claimed first, so a second click cannot return the order twice.
    await moveRequest(id, ["approved"], "completed", { by: staff.userId, note, set: { refundAmount: refund, refundNote: note || "", wholeOrder: true } });
    try {
      const updated = await orderService().transition(order, "returned", { by: staff.userId, note: `Return ${request.returnNumber}` });
      orderService().announce(updated, "returned");
    } catch (error) {
      await ReturnRequest.updateOne({ _id: id }, { $set: { status: "approved", refundAmount: null, wholeOrder: false }, $pop: { history: 1 } });
      throw error;
    }
    // The order's own "returned" update tells the customer about the refund.
    await creditNotes.issueQuietly(await ReturnRequest.findById(id).lean());
    return getReturn(id);
  }

  const maxRefund = isPaid(order) ? order.total - (order.refundedAmount || 0) : 0;
  const amount = refundAmount ?? (isPaid(order) ? suggestedRefund(order, request) : 0);
  if (amount > maxRefund) throw new AppError(`The refund can be up to ${formatRupees(maxRefund)}`, 400);

  await completePartially(order, request, { refundAmount: amount, note }, staff, payment);
  const done = await ReturnRequest.findById(id).lean();
  const refundLine = !amount
    ? "There is nothing to refund for this return."
    : done.refundId
      ? `Your refund of ${formatRupees(amount)} is on its way to your original payment method (usually 5 to 7 working days).`
      : `Your refund of ${formatRupees(amount)} is being sent by our team; we will tell you if we need your UPI ID or bank details.`;
  await creditNotes.issueQuietly(done);
  await tellCustomer(done, order, "completed", [`Your return ${done.returnNumber} (order ${order.orderNumber}) is complete:`, ...itemWords(done.items), refundLine, ...words]);
  return getReturn(id);
};

/**
 * An order marked returned on its own page (the whole parcel came back):
 * its open request is completed, or, when there was none, a completed
 * request is recorded for the units still out, so the return is on the
 * Returns screen and the customer's order page and gets its GST credit
 * note (E51) like any other. The refund is what the step paid back.
 */
const closeForReturnedOrder = async (order, by) => {
  const refund = order.paymentStatus === "refunded" ? order.total - (order.refundedAmount || 0) : 0;
  const done = { status: "completed", wholeOrder: true, refundAmount: refund };
  let request = await ReturnRequest.findOneAndUpdate(
    { orderId: order._id, status: { $in: OPEN_RETURN_STATUSES } },
    { $set: done, $push: { history: { status: "completed", by, note: "The whole order was marked returned" } } },
    { returnDocument: "after" }
  ).lean();

  if (!request) {
    const items = order.items
      .map((item, index) => ({ item, index, quantity: item.quantity - (item.returnedQuantity || 0) }))
      .filter(({ item, quantity }) => !item.isGift && quantity > 0)
      .map(({ item, index, quantity }) => ({
        index,
        variantId: item.variantId,
        productName: item.productName,
        variantName: item.variantName,
        sku: item.sku,
        image: item.image,
        kind: item.kind,
        condition: item.condition,
        quantity,
      }));
    // Everything already came back through partial returns: nothing new to record.
    if (!items.length) return;
    request = (
      await ReturnRequest.create({
        returnNumber: await nextReturnNumber(),
        orderId: order._id,
        orderNumber: order.orderNumber,
        userId: order.userId,
        items,
        reason: "other",
        details: "Marked returned by the store",
        ...done,
        history: [{ status: "completed", by, note: "Marked returned on the order page" }],
      })
    ).toObject();
  }
  await creditNotes.issueQuietly(request);
};

/**
 * A return's GST credit note as a PDF (E51), issued on first request:
 * staff for any return, a customer (or guest link) for their own.
 */
const creditNotePdf = async (returnId, { orderId, userId } = {}) => {
  const filter = { _id: returnId, ...(orderId ? { orderId } : {}), ...(userId ? { userId } : {}) };
  const request = await ReturnRequest.findOne(filter).lean();
  if (!request) throw new AppError("Return request not found", 404);
  const note = await creditNotes.creditNoteFor(request);
  return { note, pdf: await creditNotes.renderCreditNotePdf(note) };
};

/** Open requests waiting for the team: new ones to decide and approved ones to receive. */
const countOpen = async () => {
  const rows = await ReturnRequest.aggregate([{ $match: { status: { $in: OPEN_RETURN_STATUSES } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]);
  return { requested: rows.find((row) => row._id === "requested")?.count ?? 0, approved: rows.find((row) => row._id === "approved")?.count ?? 0 };
};

module.exports = {
  REASON_WORDS,
  requestReturn,
  cancelReturn,
  listReturns,
  getReturn,
  approveReturn,
  rejectReturn,
  completeReturn,
  closeForReturnedOrder,
  countOpen,
  creditNotePdf,
  suggestedRefund,
  nextReturnNumber,
};
