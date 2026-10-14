const Order = require("../../models/Order");
const User = require("../../models/User");
const Payment = require("../../models/Payment");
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

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A customer only ever sees their own orders; a foreign id is a 404. */
const ownerFilter = (user) => (user.role === "admin" ? {} : { userId: user.userId });

const findVisible = async (orderId, user) => {
  const order = await Order.findOne({ _id: orderId, ...ownerFilter(user) });
  if (!order) throw new AppError("Order not found", 404);
  return order;
};

/** What the viewer may do next with this order. */
const actionsFor = (order, user) => {
  if (user.role === "admin") {
    return {
      nextStatuses: ORDER_TRANSITIONS[order.orderStatus].filter(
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

const toDetail = async (order, user) => {
  const payment = await Payment.findOne({ orderId: order._id })
    .select("method provider status transactionId amount paidAt refundedAt failureReason")
    .lean();

  const detail = order.toObject();
  delete detail.idempotencyKey;
  delete detail.__v;

  if (user.role === "admin") {
    await Order.populate(detail, [
      { path: "userId", select: "name email phone" },
      // Who made each status change (null = the system, e.g. a verified payment).
      { path: "statusHistory.by", select: "name role" },
    ]);
    detail.customerOrderCount = await Order.countDocuments({ userId: order.userId });
  }

  // WhatsApp updates sent for this order (admins also see why one failed).
  detail.whatsappUpdates = await orderUpdates.updatesFor(order._id, { withErrors: user.role === "admin" });

  return { ...detail, payment, actions: actionsFor(order, user) };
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
    ? { _id: order.userId._id, name: order.userId.name, email: order.userId.email, phone: order.userId.phone }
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
  return { $or: [{ orderNumber: pattern }, { userId: { $in: userIds } }] };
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
  const isAdmin = user.role === "admin";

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
    .select("orderNumber createdAt orderStatus paymentStatus paymentMethod total items userId")
    .lean();

  if (isAdmin) query.populate({ path: "userId", select: "name email phone" });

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
      for (const item of order.items) {
        await inventoryService.restoreForOrder(
          {
            variantId: item.variantId,
            quantity: item.quantity,
            type: to === "cancelled" ? "cancellation" : "return",
            orderId: order._id,
            performedBy: by,
            reason: `Order ${order.orderNumber} ${to}`,
          },
          onRollback
        );
      }

      const soldCount = (sign) =>
        Product.bulkWrite(
          order.items.map((item) => ({
            updateOne: { filter: { _id: item.productId }, update: { $inc: { soldCount: sign * item.quantity } } },
          }))
        );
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
    }

    return updated;
  });
};

/** Queues the WhatsApp update for a status, when there is one for it. */
const announce = (order, status) => {
  if (ORDER_UPDATE_EVENTS.includes(status)) orderUpdates.notifyOrder(order._id, status);
};

/** Admin: any allowed lifecycle step. */
const changeStatus = async (orderId, { status, note }, admin) => {
  const order = await findVisible(orderId, admin);
  const updated = await transition(order, status, { by: admin.userId, note });
  announce(updated, status);
  return toDetail(updated, admin);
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

/** Admin: send a failed WhatsApp update again. */
const resendWhatsApp = async (orderId, event, admin) => {
  const order = await findVisible(orderId, admin);
  await orderUpdates.resend(order._id, event);
  return toDetail(order, admin);
};

/** Customer: cancel their own order before it is processed. */
const cancelOrder = async (orderId, { reason }, user) => {
  const order = await findVisible(orderId, user);

  if (user.role !== "admin" && !CUSTOMER_CANCELLABLE.includes(order.orderStatus)) {
    throw new AppError(
      `This order is already ${order.orderStatus} and can no longer be cancelled. Please contact support.`,
      400
    );
  }

  const who = user.role === "admin" ? "Cancelled by the store" : "Cancelled by customer";
  const updated = await transition(order, "cancelled", {
    by: user.userId,
    note: reason ? `${who}: ${reason}` : who,
  });
  announce(updated, "cancelled");

  return toDetail(updated, user);
};

module.exports = {
  listOrders,
  getOrder,
  changeStatus,
  cancelOrder,
  setWhatsAppUpdates,
  resendWhatsApp,
};
