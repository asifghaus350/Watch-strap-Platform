const Invoice = require("../../models/Invoice");
const invoiceService = require("./invoice.service");
const Order = require("../../models/Order");
const User = require("../../models/User");
const Payment = require("../../models/Payment");
const razorpay = require("../payments/razorpay");
const Product = require("../../models/Product");
const Coupon = require("../../models/Coupon");
const AppError = require("../../errors/AppError");
const inventoryService = require("../inventory/inventory.service");
const couponService = require("../coupons/coupon.service");
const promotionService = require("../promotions/promotion.service");
const Promotion = require("../../models/Promotion");
const { ORDER_STATUSES, ORDER_TRANSITIONS, CUSTOMER_CANCELLABLE } = require("../../constants/enums");
const { runAtomic } = require("../../utils/atomic");
const { istDayStart, addDays } = require("../../utils/indiaTime");
const orderUpdates = require("../notifications/orderUpdates.service");
const { ORDER_UPDATE_EVENTS } = require("../../constants/enums");
const { can, isStaff } = require("../../constants/permissions");
const shiprocket = require("../shipping/shiprocket");
const { getSettings } = require("../settings/settings.service");
const { returnsForOrder } = require("../returns/returnInfo");
const { orderDeliveryEstimate } = require("../shipping/delivery.service");

// Loaded when needed: the return flow itself uses this service.
const returnService = () => require("../returns/return.service");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A customer only ever sees their own orders; a foreign id is a 404. Staff see every order. */
const ownerFilter = (user) => (isStaff(user) ? {} : { userId: user.userId });

const findVisible = async (orderId, user) => {
  const order = await Order.findOne({ _id: orderId, ...ownerFilter(user) });
  if (!order) throw new AppError("Order not found", 404);
  return order;
};

/** What the viewer may do next with this order. */
const actionsFor = (order, user) => {
  if (isStaff(user)) {
    return {
      // Support staff may cancel but not move an order along (D45).
      nextStatuses: ORDER_TRANSITIONS[order.orderStatus].filter((status) => can(user, "fulfilment") || status === "cancelled").filter(
        // An online order is confirmed by its payment, not by hand.
        (status) => !(status === "confirmed" && order.paymentMethod === "mock" && order.paymentStatus !== "paid")
      ),
      canCancel: ORDER_TRANSITIONS[order.orderStatus].includes("cancelled"),
      canPay: false,
    };
  }

  return {
    nextStatuses: [],
    canCancel: CUSTOMER_CANCELLABLE.includes(order.orderStatus),
    canPay: order.paymentMethod === "mock" && order.orderStatus === "pending" && order.paymentStatus !== "paid",
  };
};

/** Watch lines still waiting for a serial number per unit (M11 Part 4). */
const missingSerials = (order) =>
  order.items.filter((item) => item.kind === "watch" && !item.isGift && (item.serialNumbers?.filter(Boolean).length ?? 0) < item.quantity);

const assertSerials = (order) => {
  const missing = missingSerials(order);
  if (missing.length) {
    throw new AppError(`Add the serial number of each watch before shipping: ${missing.map((item) => item.productName).join(", ")}`, 400);
  }
};

const toDetail = async (order, user) => {
  const payment = await Payment.findOne({ orderId: order._id })
    .select("method provider status transactionId amount paidAt refundedAt refundId failureReason")
    .lean();

  const detail = order.toObject();
  delete detail.idempotencyKey;
  delete detail.__v;

  if (isStaff(user)) {
    await Order.populate(detail, [
      { path: "userId", select: "name email phone isGuest" },
      // Who made each status change (null = the system, e.g. a verified payment).
      { path: "statusHistory.by", select: "name role" },
    ]);
    // A guest (D44) is known by the email typed at checkout.
    if (order.guestEmail && detail.userId) detail.userId.email = order.guestEmail;
    detail.customerOrderCount = await Order.countDocuments(order.guestEmail ? { guestEmail: order.guestEmail } : { userId: order.userId });
  }

  // WhatsApp updates sent for this order (admins also see why one failed).
  // Updates sent for this order on every channel (D43); whatsappUpdates keeps the WhatsApp ones.
  // When it should arrive (null once delivered, cancelled or returned).
  detail.expectedDelivery = orderDeliveryEstimate(order);
  detail.orderUpdates = await orderUpdates.updatesFor(order._id, { withErrors: isStaff(user) });
  detail.whatsappUpdates = detail.orderUpdates.filter((update) => update.channel === "whatsapp");

  // The GST invoice (M11 Part 4): issued, ready to issue, or not yet.
  const invoice = await Invoice.findOne({ orderId: order._id }).select("number issuedAt").lean();
  detail.missingSerials = missingSerials(order).length;
  // A watch order's invoice waits for the serial numbers it prints.
  detail.invoice = invoice
    ? { number: invoice.number, issuedAt: invoice.issuedAt, ready: true }
    : {
        number: null,
        issuedAt: null,
        ready: order.orderStatus !== "cancelled" && !detail.missingSerials && (invoiceService.ISSUABLE.includes(order.orderStatus) || order.paymentStatus === "paid"),
      };

  // Return requests (customer item 6) and, for the customer, what can still go back.
  const returnInfo = await returnsForOrder(order, await getSettings(), { customer: !isStaff(user) });
  detail.returns = returnInfo.returns;
  detail.returnable = returnInfo.returnable;

  return { ...detail, payment, actions: { ...actionsFor(order, user), canRequestReturn: returnInfo.canRequestReturn } };
};

const toListItem = (order) => ({
  _id: order._id,
  orderNumber: order.orderNumber,
  createdAt: order.createdAt,
  orderStatus: order.orderStatus,
  paymentStatus: order.paymentStatus,
  paymentMethod: order.paymentMethod,
  total: order.total,
  itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
  preview: order.items.slice(0, 3).map((item) => ({ productName: item.productName, image: item.image })),
  customer: order.userId?.name
    ? {
        _id: order.userId._id,
        name: order.userId.name,
        email: order.userId.email ?? order.guestEmail ?? undefined,
        phone: order.userId.phone,
        isGuest: Boolean(order.userId.isGuest),
      }
    : undefined,
});

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  total_desc: { total: -1, _id: -1 },
  total_asc: { total: 1, _id: 1 },
};

// "WS-2610", "ws-261013-0001": the start of an order number.
const ORDER_NUMBER_START = /^ws-?\d/i;

/**
 * Admin search: an order number (or part of one), or a customer's name or
 * email. A search that starts like an order number is matched from the
 * start, so it uses the unique orderNumber index instead of reading every order.
 */
const searchFilter = async (search) => {
  const text = search.trim();
  if (ORDER_NUMBER_START.test(text)) {
    const normalised = text.toUpperCase().replace(/^WS-?/, "WS-");
    return { orderNumber: new RegExp(`^${escapeRegex(normalised)}`) };
  }
  const pattern = new RegExp(escapeRegex(text), "i");
  const userIds = await User.find({ $or: [{ name: pattern }, { email: pattern }, { phone: pattern }] }).distinct("_id");
  return { $or: [{ orderNumber: pattern }, { guestEmail: pattern }, { userId: { $in: userIds } }] };
};

/** Orders per status for the admin's current filters (all statuses, not just the selected one). */
const countByStatus = async (filter) => {
  const rows = await Order.aggregate([{ $match: filter }, { $group: { _id: "$orderStatus", count: { $sum: 1 } } }]);
  return Object.fromEntries(ORDER_STATUSES.map((status) => [status, rows.find((row) => row._id === status)?.count ?? 0]));
};

/**
 * Customers get their own orders. Admins get every order and can filter by
 * status, payment, placed date (Indian days) and a search, sort by date or
 * total, and get a count per status for tabs.
 */
const listOrders = async (
  user,
  { status, paymentStatus, paymentMethod, search, from, to, userId, sort = "newest", page = 1, limit = 10 }
) => {
  const filter = { ...ownerFilter(user) };
  const isAdmin = isStaff(user);

  if (isAdmin) {
    if (userId) filter.userId = userId;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = istDayStart(from);
      if (to) filter.createdAt.$lt = istDayStart(addDays(to, 1));
    }
    if (search) Object.assign(filter, await searchFilter(search));
  }

  const listFilter = status ? { ...filter, orderStatus: status } : filter;

  const query = Order.find(listFilter)
    .sort(SORTS[isAdmin ? sort : "newest"] || SORTS.newest)
    .skip((page - 1) * limit)
    .limit(limit)
    .select("orderNumber createdAt orderStatus paymentStatus paymentMethod total items userId guestEmail")
    .lean();

  if (isAdmin) query.populate({ path: "userId", select: "name email phone isGuest" });

  const [orders, total, statusCounts] = await Promise.all([
    query,
    Order.countDocuments(listFilter),
    isAdmin ? countByStatus(filter) : undefined,
  ]);

  return {
    items: orders.map(toListItem),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit), ...(statusCounts ? { statusCounts } : {}) },
  };
};

const getOrder = async (orderId, user) => toDetail(await findVisible(orderId, user), user);

const STATUS_WORDS = {
  confirmed: "confirmed",
  processing: "moved to processing",
  shipped: "shipped",
  delivered: "marked delivered",
  cancelled: "cancelled",
  returned: "marked returned",
};

/**
 * Moves an order to `to` and applies the side effects of that step:
 * - cancelled / returned: stock goes back, sold counts drop, a paid order
 *   is refunded; a cancelled order also gives its coupon use back
 * - delivered: a cash-on-delivery order becomes paid
 *
 * The status change itself is conditional on the status we read, so two
 * admins (or an admin and the customer) cannot both apply a change.
 */
const transition = async (order, to, { by, note }) => {
  const from = order.orderStatus;

  if (!ORDER_TRANSITIONS[from].includes(to)) {
    throw new AppError(`An order that is ${from} cannot be ${STATUS_WORDS[to] || to}`, 400);
  }

  if (to === "confirmed" && order.paymentMethod === "mock" && order.paymentStatus !== "paid") {
    throw new AppError("This order is confirmed automatically once its online payment succeeds", 400);
  }

  return runAtomic(async ({ onRollback }) => {
    const set = { orderStatus: to };
    const releasesStock = to === "cancelled" || to === "returned";
    const refunds = releasesStock && order.paymentStatus === "paid";
    const collectsCash = to === "delivered" && order.paymentMethod === "cod";

    if (refunds) set.paymentStatus = "refunded";
    if (collectsCash) set.paymentStatus = "paid";

    const updated = await Order.findOneAndUpdate(
      { _id: order._id, orderStatus: from },
      { $set: set, $push: { statusHistory: { status: to, by, note, at: new Date() } } },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new AppError("This order was just updated by someone else. Refresh and try again.", 409);
    }

    onRollback(() =>
      Order.updateOne(
        { _id: order._id },
        { $set: { orderStatus: from, paymentStatus: order.paymentStatus }, $pop: { statusHistory: 1 } }
      )
    );

    if (releasesStock) {
      // Units already back through a partial return (return requests) are not counted twice.
      const stillOut = (item) => item.quantity - (item.returnedQuantity || 0);
      for (const item of order.items.filter((line) => stillOut(line) > 0)) {
        await inventoryService.restoreForOrder(
          {
            variantId: item.variantId,
            quantity: stillOut(item),
            type: to === "cancelled" ? "cancellation" : "return",
            orderId: order._id,
            performedBy: by,
            reason: `Order ${order.orderNumber} ${to}`,
          },
          onRollback
        );
      }

      // Gifts were never counted as sold (checkout), so they are not taken off either.
      const sold = order.items.filter((item) => !item.isGift && stillOut(item) > 0);
      const soldCount = (sign) =>
        sold.length
          ? Product.bulkWrite(
              sold.map((item) => ({
                updateOne: { filter: { _id: item.productId }, update: { $inc: { soldCount: sign * stillOut(item) } } },
              }))
            )
          : null;
      await soldCount(-1);
      onRollback(() => soldCount(1));
    }

    if (to === "cancelled") {
      for (const promotion of (order.promotions ?? []).filter((item) => item.type !== "set")) {
        await promotionService.release(promotion.promotionId);
        onRollback(() => Promotion.updateOne({ _id: promotion.promotionId }, { $inc: { usedCount: 1 } }));
      }
    }

    // A cancelled order gives its coupon use back; a returned one does not
    // (decided 2026-10-15: the coupon was used for a delivered order).
    if (to === "cancelled" && order.couponCode) {
      await couponService.release(order.couponCode);
      onRollback(() => Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } }));
    }

    if (refunds || collectsCash) {
      const before = await Payment.findOne({ orderId: order._id }).lean();
      const change = refunds
        ? { status: "refunded", refundedAt: new Date() }
        : { status: "paid", paidAt: new Date(), transactionId: `COD-${order.orderNumber}` };

      await Payment.updateOne({ orderId: order._id }, { $set: change });
      if (before) {
        onRollback(() =>
          Payment.updateOne(
            { _id: before._id },
            {
              $set: {
                status: before.status,
                paidAt: before.paidAt,
                refundedAt: before.refundedAt,
                transactionId: before.transactionId,
              },
            }
          )
        );
      }

      // Last, so nothing after it can undo the status while the money is already on its way back:
      // if Razorpay refuses, the whole change is rolled back and staff see why.
      if (refunds && before?.provider === "razorpay" && before.transactionId && !before.refundId) {
        const refundId = await razorpay.refund({
          gatewayPaymentId: before.transactionId,
          // What partial returns have not paid back yet.
          amount: before.amount - (order.refundedAmount || 0),
          note: `Order ${order.orderNumber} ${to}`,
        });
        await Payment.updateOne({ _id: before._id }, { $set: { refundId } });
      }
    }

    return updated;
  });
};

/** Queues the WhatsApp update for a status, when there is one for it. */
const announce = (order, status) => {
  if (ORDER_UPDATE_EVENTS.includes(status)) orderUpdates.notifyOrder(order._id, status);
};

/** The courier fields staff may type in (D43); empty ones are cleared. */
const manualShipment = (current, { courier, awb, trackingUrl }) => ({
  ...(current || {}),
  provider: current?.provider || "manual",
  courier: courier?.trim() || null,
  awb: awb?.trim() || null,
  trackingUrl: trackingUrl?.trim() || null,
  bookedAt: current?.bookedAt || new Date(),
});

/**
 * Staff: any allowed lifecycle step. Marking an order shipped may carry the
 * courier and tracking number, saved before the customer is told.
 */
const changeStatus = async (orderId, { status, note, shipment }, admin) => {
  if (status !== "cancelled" && !can(admin, "fulfilment")) {
    throw new AppError("You are not authorized to perform this action", 403);
  }
  const order = await findVisible(orderId, admin);
  if (status === "shipped") assertSerials(order);
  let updated = await transition(order, status, { by: admin.userId, note });
  if (status === "returned") await returnService().closeForReturnedOrder(updated, admin.userId);
  if (status === "shipped" && shipment) {
    updated = await Order.findByIdAndUpdate(order._id, { $set: { shipment: manualShipment(updated.shipment?.toObject?.() ?? updated.shipment, shipment) } }, { returnDocument: "after" });
  }
  announce(updated, status);
  return toDetail(updated, admin);
};

const SHIPPABLE = ["confirmed", "processing", "shipped", "delivered"];

/** Staff: type in or correct the courier and tracking number (D43). */
const setShipment = async (orderId, fields, user) => {
  const order = await findVisible(orderId, user);
  if (!SHIPPABLE.includes(order.orderStatus)) {
    throw new AppError(`An order that is ${order.orderStatus} has no parcel to track`, 400);
  }
  order.shipment = manualShipment(order.shipment?.toObject?.(), fields);
  await order.save();
  return toDetail(order, user);
};

/** Staff: book the parcel with Shiprocket and keep its courier and tracking number (D43). */
const bookCourier = async (orderId, user) => {
  if (!shiprocket.isConfigured()) throw new AppError("Shiprocket is not set up on this store", 400);
  const order = await findVisible(orderId, user);
  if (!["confirmed", "processing"].includes(order.orderStatus)) {
    throw new AppError("Book the courier once the order is confirmed and before it ships", 400);
  }
  if (order.shipment?.awb) throw new AppError(`This order already has a tracking number (${order.shipment.awb})`, 409);
  assertSerials(order);

  const owner = order.guestEmail ? null : await User.findById(order.userId).select("email").lean();
  const booked = await shiprocket.bookShipment(order.toObject(), order.guestEmail || owner?.email);
  order.shipment = { provider: "shiprocket", ...booked, bookedAt: new Date() };
  await order.save();
  return toDetail(order, user);
};

/**
 * Staff: the serial number of each watch unit (M11 Part 4), printed on the
 * invoice and kept for warranty claims. `items` is [{ index, serialNumbers }]
 * with one number per unit. Not once the order is delivered or closed, nor
 * once its invoice is issued.
 */
const setSerials = async (orderId, items, user) => {
  const order = await findVisible(orderId, user);
  if (["delivered", "cancelled", "returned"].includes(order.orderStatus)) {
    throw new AppError(`An order that is ${order.orderStatus} cannot change its serial numbers`, 400);
  }
  if (await Invoice.exists({ orderId: order._id })) {
    throw new AppError("The invoice is already issued with these serial numbers", 400);
  }
  for (const { index, serialNumbers } of items) {
    const item = order.items[index];
    if (!item || item.kind !== "watch" || item.isGift) throw new AppError(`Line ${index + 1} is not a watch`, 400);
    const numbers = serialNumbers.map((value) => value.trim().toUpperCase()).filter(Boolean);
    if (numbers.length !== item.quantity) {
      throw new AppError(`${item.productName}: enter ${item.quantity} serial number${item.quantity === 1 ? "" : "s"}`, 400);
    }
    item.serialNumbers = numbers;
  }
  const all = order.items.flatMap((item) => item.serialNumbers || []);
  if (new Set(all).size !== all.length) throw new AppError("Each watch needs its own serial number", 400);
  order.markModified("items");
  await order.save();
  return toDetail(order, user);
};

/** The order's GST invoice as a PDF (owner, guest link or staff), issued on first request. */
const getInvoicePdf = async (orderId, user) => {
  const order = await findVisible(orderId, user);
  const issuable = invoiceService.ISSUABLE.includes(order.orderStatus) || order.paymentStatus === "paid";
  if (issuable && order.orderStatus !== "cancelled" && missingSerials(order).length && !(await Invoice.exists({ orderId: order._id, number: { $exists: true } }))) {
    throw new AppError("The invoice is ready once the order is packed with its watch serial numbers", 400);
  }
  const invoice = await invoiceService.invoiceFor(order.toObject());
  return { invoice, pdf: await invoiceService.renderInvoicePdf(invoice) };
};

// What Shiprocket's tracking statuses mean for the order (D43).
const COURIER_SHIPPED = ["PICKED UP", "SHIPPED", "IN TRANSIT", "REACHED AT DESTINATION HUB", "OUT FOR DELIVERY"];
const COURIER_DELIVERED = ["DELIVERED"];
const FORWARD = ["confirmed", "processing", "shipped", "delivered"];

/**
 * The courier's tracking webhook: records the latest status and moves the
 * order forward when the parcel is picked up or delivered (as the system,
 * with the courier's words as the note). Unknown tracking numbers and
 * orders that were cancelled are left alone.
 * @returns {Promise<boolean>} whether an order was found
 */
const applyCourierStatus = async ({ awb, status, at }) => {
  const order = await Order.findOne({ "shipment.awb": String(awb) });
  if (!order) return false;

  const word = String(status || "").trim().toUpperCase();
  const when = at && !Number.isNaN(Date.parse(at)) ? new Date(at) : new Date();
  await Order.updateOne({ _id: order._id }, { $set: { "shipment.lastStatus": word.slice(0, 60), "shipment.lastEventAt": when } });

  const target = COURIER_DELIVERED.includes(word) ? "delivered" : COURIER_SHIPPED.includes(word) ? "shipped" : null;
  if (!target || !FORWARD.includes(order.orderStatus)) return true;
  // A watch order waits for its serial numbers before it moves (M11): staff see the courier's word.
  if (missingSerials(order).length && FORWARD.indexOf(order.orderStatus) < FORWARD.indexOf("shipped")) return true;

  let current = order;
  while (FORWARD.indexOf(current.orderStatus) < FORWARD.indexOf(target)) {
    const next = FORWARD[FORWARD.indexOf(current.orderStatus) + 1];
    current = await transition(current, next, { by: null, note: `Courier update: ${word.toLowerCase()}` });
    announce(current, next);
  }
  return true;
};

/**
 * Turns this order's WhatsApp updates off, or back on (to the delivery
 * phone). Updates already sent stay sent; missed ones are not sent later.
 */
const setWhatsAppUpdates = async (orderId, enabled, user) => {
  const order = await findVisible(orderId, user);
  order.whatsapp = enabled
    ? { phone: order.shippingAddress.phone, optedInAt: order.whatsapp?.optedInAt || new Date() }
    : { phone: null, optedInAt: order.whatsapp?.optedInAt || null };
  await order.save();
  return toDetail(order, user);
};

/** Staff: send a failed update again (WhatsApp by default; email or SMS too, D43). */
const resendWhatsApp = async (orderId, event, admin, channel = "whatsapp") => {
  const order = await findVisible(orderId, admin);
  await orderUpdates.resend(order._id, event, channel);
  return toDetail(order, admin);
};

/** Customer: cancel their own order before it is processed. */
const cancelOrder = async (orderId, { reason }, user) => {
  const order = await findVisible(orderId, user);

  if (!isStaff(user) && !CUSTOMER_CANCELLABLE.includes(order.orderStatus)) {
    throw new AppError(
      `This order is already ${order.orderStatus} and can no longer be cancelled. Please contact support.`,
      400
    );
  }

  const who = isStaff(user) ? "Cancelled by the store" : "Cancelled by customer";
  const updated = await transition(order, "cancelled", {
    by: user.userId,
    note: reason ? `${who}: ${reason}` : who,
  });
  announce(updated, "cancelled");

  return toDetail(updated, user);
};

const NOT_FOUND_BY_CONTACT = "We could not find an order with that number and email or mobile number";

/** "+91 98765 43210" → "9876543210"; an email is lowercased. */
const normaliseContact = (contact) => {
  const text = String(contact).trim();
  return text.includes("@") ? { email: text.toLowerCase() } : { phone: text.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "") };
};

/**
 * "Track order" (D44): anyone with the order number and the email or
 * mobile number used for it sees where it is, without signing in. The
 * answer leaves out the street address and the payment ids, and a wrong
 * pair gets the same 404 as an unknown number.
 */
const trackOrder = async ({ orderNumber, contact }) => {
  const order = await Order.findOne({ orderNumber: String(orderNumber).trim().toUpperCase() });
  if (!order) throw new AppError(NOT_FOUND_BY_CONTACT, 404);

  const owner = await User.findById(order.userId).select("email phone").lean();
  const { email, phone } = normaliseContact(contact);
  const matches = email
    ? email === order.guestEmail || email === owner?.email
    : phone === order.shippingAddress.phone || phone === owner?.phone;
  if (!matches) throw new AppError(NOT_FOUND_BY_CONTACT, 404);

  const detail = await toDetail(order, { role: "customer" });
  const { city, state, postalCode } = detail.shippingAddress;
  return {
    _id: detail._id,
    orderNumber: detail.orderNumber,
    createdAt: detail.createdAt,
    orderStatus: detail.orderStatus,
    paymentStatus: detail.paymentStatus,
    paymentMethod: detail.paymentMethod,
    items: detail.items,
    subtotal: detail.subtotal,
    promotionDiscount: detail.promotionDiscount,
    promotions: detail.promotions,
    discount: detail.discount,
    couponCode: detail.couponCode,
    shippingFee: detail.shippingFee,
    tax: detail.tax,
    total: detail.total,
    shippingAddress: { city, state, postalCode },
    shipment: detail.shipment
      ? { courier: detail.shipment.courier, awb: detail.shipment.awb, trackingUrl: detail.shipment.trackingUrl, lastStatus: detail.shipment.lastStatus }
      : null,
    statusHistory: detail.statusHistory.map(({ status, note, at }) => ({ status, note, at })),
    expectedDelivery: detail.expectedDelivery,
    // The order's returns, as the customer sees them (no staff ids).
    returns: detail.returns,
    isGuestOrder: Boolean(order.guestEmail),
    actions: { canPay: detail.actions.canPay },
  };
};

module.exports = {
  transition,
  announce,
  setSerials,
  getInvoicePdf,
  missingSerials,
  listOrders,
  getOrder,
  trackOrder,
  setShipment,
  bookCourier,
  applyCourierStatus,
  changeStatus,
  cancelOrder,
  setWhatsAppUpdates,
  resendWhatsApp,
};
