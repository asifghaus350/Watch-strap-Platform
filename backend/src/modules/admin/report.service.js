const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { COUNTED_ORDERS, averageOrder } = require("./salesFilter");
const { revenueByDay, topProducts } = require("./dashboard.service");
const { istDateString, istDayStart, addDays, daysBetween, isValidDay } = require("../../utils/indiaTime");

const MAX_DAYS = 366;

/**
 * The report period as Indian calendar days, both included. Defaults to
 * the last 30 days.
 */
const resolveRange = ({ from, to }, now = new Date()) => {
  const end = to || istDateString(now);
  const start = from || addDays(end, -29);

  if (!isValidDay(start) || !isValidDay(end)) throw new AppError("Dates must look like 2026-09-30", 400);
  if (start > end) throw new AppError("The start date must be on or before the end date", 400);
  if (daysBetween(start, end).length > MAX_DAYS) throw new AppError(`Choose a period of up to ${MAX_DAYS} days`, 400);

  return { from: start, to: end, start: istDayStart(start), end: istDayStart(addDays(end, 1)) };
};

/**
 * Sales for a period: totals, a day-by-day series, the split by payment
 * method and the best-selling products. Cancelled and returned orders are
 * counted separately, not in revenue.
 */
const getSalesReport = async (query, now) => {
  const range = resolveRange(query, now);
  const inRange = { createdAt: { $gte: range.start, $lt: range.end } };

  const [[totals], byMethod, [lost], byDay, products] = await Promise.all([
    Order.aggregate([
      { $match: { ...COUNTED_ORDERS, ...inRange } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          units: { $sum: {
            $sum: {
              $map: {
                // Free gifts ship with the order but are not sold.
                input: { $filter: { input: "$items", cond: { $ne: ["$$this.isGift", true] } } },
                in: "$$this.quantity",
              },
            },
          } },
          grossSales: { $sum: "$subtotal" },
          // Promotions and coupons together.
          discounts: { $sum: { $add: ["$discount", { $ifNull: ["$promotionDiscount", 0] }] } },
          shipping: { $sum: "$shippingFee" },
          revenue: { $sum: "$total" },
          couponOrders: { $sum: { $cond: [{ $ifNull: ["$couponCode", false] }, 1, 0] } },
        },
      },
    ]),
    Order.aggregate([
      { $match: { ...COUNTED_ORDERS, ...inRange } },
      { $group: { _id: "$paymentMethod", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
      { $project: { _id: 0, method: "$_id", orders: 1, revenue: 1 } },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate([
      { $match: { ...inRange, orderStatus: { $in: ["cancelled", "returned"] } } },
      {
        $group: {
          _id: null,
          cancelled: { $sum: { $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0] } },
          returned: { $sum: { $cond: [{ $eq: ["$orderStatus", "returned"] }, 1, 0] } },
          refunded: { $sum: { $cond: [{ $eq: ["$paymentStatus", "refunded"] }, "$total", 0] } },
        },
      },
    ]),
    revenueByDay(range.from, range.to),
    topProducts(range.start, range.end, 10),
  ]);

  const summary = {
    orders: totals?.orders ?? 0,
    units: totals?.units ?? 0,
    grossSales: totals?.grossSales ?? 0,
    discounts: totals?.discounts ?? 0,
    shipping: totals?.shipping ?? 0,
    revenue: totals?.revenue ?? 0,
    couponOrders: totals?.couponOrders ?? 0,
    cancelledOrders: lost?.cancelled ?? 0,
    returnedOrders: lost?.returned ?? 0,
    refunded: lost?.refunded ?? 0,
  };
  summary.averageOrderValue = averageOrder(summary.revenue, summary.orders);

  return { range: { from: range.from, to: range.to }, summary, byDay, byPaymentMethod: byMethod, topProducts: products };
};

/** Quotes a CSV cell when it contains a comma, quote or line break. */
const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  // A leading = + - @ would run as a formula in Excel; prefix it.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const rupees = (paise) => (paise / 100).toFixed(2);

const CSV_COLUMNS = [
  ["Date (IST)", (order) => istDateString(order.createdAt)],
  ["Order number", (order) => order.orderNumber],
  ["Customer", (order) => order.userId?.name],
  ["Email", (order) => order.userId?.email],
  ["Mobile", (order) => order.userId?.phone],
  ["Status", (order) => order.orderStatus],
  ["Payment method", (order) => order.paymentMethod],
  ["Payment status", (order) => order.paymentStatus],
  ["Items", (order) => order.items.filter((item) => !item.isGift).reduce((sum, item) => sum + item.quantity, 0)],
  ["Subtotal (INR)", (order) => rupees(order.subtotal)],
  ["Promotion discount (INR)", (order) => rupees(order.promotionDiscount ?? 0)],
  ["Coupon discount (INR)", (order) => rupees(order.discount)],
  ["Coupon", (order) => order.couponCode],
  ["Shipping (INR)", (order) => rupees(order.shippingFee)],
  ["Total (INR)", (order) => rupees(order.total)],
  ["Counted in revenue", (order) => (order.counted ? "yes" : "no")],
];

const isCounted = (order) =>
  !["cancelled", "returned"].includes(order.orderStatus) &&
  (order.paymentMethod === "cod" || order.paymentStatus === "paid");

/**
 * Every order in the period (counted or not) as CSV, oldest first. Amounts
 * are plain rupee numbers; the byte-order mark makes Excel read non-English
 * customer names as UTF-8.
 */
const getSalesCsv = async (query, now) => {
  const range = resolveRange(query, now);

  const orders = await Order.find({ createdAt: { $gte: range.start, $lt: range.end } })
    .sort({ createdAt: 1, _id: 1 })
    .select("orderNumber createdAt orderStatus paymentMethod paymentStatus items.quantity items.isGift subtotal promotionDiscount discount couponCode shippingFee total userId")
    .populate({ path: "userId", select: "name email phone" })
    .lean();

  const lines = [CSV_COLUMNS.map(([header]) => csvCell(header)).join(",")];
  for (const order of orders) {
    const row = { ...order, counted: isCounted(order) };
    lines.push(CSV_COLUMNS.map(([, value]) => csvCell(value(row))).join(","));
  }

  return {
    filename: `sales-${range.from}-to-${range.to}.csv`,
    body: `﻿${lines.join("\r\n")}\r\n`,
    count: orders.length,
  };
};

module.exports = { resolveRange, getSalesReport, getSalesCsv, csvCell };
