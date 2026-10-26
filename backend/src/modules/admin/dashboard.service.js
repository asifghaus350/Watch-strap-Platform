const Order = require("../../models/Order");
const User = require("../../models/User");
const ProductVariant = require("../../models/ProductVariant");
const Review = require("../../models/Review");
const GalleryPhoto = require("../../models/GalleryPhoto");
const supportService = require("../support/support.service");
const returnService = require("../returns/return.service");
const { COUNTED_ORDERS, NET_TOTAL, keptUnits, averageOrder } = require("./salesFilter");
const { TIME_ZONE, istDateString, istDayStart, addDays, daysBetween } = require("../../utils/indiaTime");

// A vintage watch (one piece, alert at 0) that sold is not "low" (M11).
const LOW_STOCK = {
  $expr: { $lte: ["$stock", "$lowStockThreshold"] },
  isActive: true,
  $or: [{ productKind: { $ne: "watch" } }, { lowStockThreshold: { $gt: 0 } }],
};

/** Orders and revenue (paise) of counted orders placed in [from, to). */
const salesBetween = async (from, to) => {
  const [row] = await Order.aggregate([
    { $match: { ...COUNTED_ORDERS, createdAt: { $gte: from, $lt: to } } },
    { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: NET_TOTAL } } },
  ]);
  return { orders: row?.orders ?? 0, revenue: row?.revenue ?? 0 };
};

/** Percent change from `before` to `now`; null when there is nothing to compare with. */
const change = (now, before) => (before === 0 ? null : Math.round(((now - before) / before) * 1000) / 10);

const revenueByDay = async (firstDay, lastDay) => {
  const rows = await Order.aggregate([
    { $match: { ...COUNTED_ORDERS, createdAt: { $gte: istDayStart(firstDay), $lt: istDayStart(addDays(lastDay, 1)) } } },
    {
      $group: {
        _id: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: TIME_ZONE } },
        orders: { $sum: 1 },
        revenue: { $sum: NET_TOTAL },
      },
    },
  ]);
  const byDay = new Map(rows.map((row) => [row._id, row]));

  return daysBetween(firstDay, lastDay).map((date) => ({
    date,
    orders: byDay.get(date)?.orders ?? 0,
    revenue: byDay.get(date)?.revenue ?? 0,
  }));
};

const topProducts = (from, to, limit = 5) =>
  Order.aggregate([
    { $match: { ...COUNTED_ORDERS, createdAt: { $gte: from, $lt: to } } },
    { $unwind: "$items" },
    // Free gifts are not sales.
    { $match: { "items.isGift": { $ne: true } } },
    {
      $group: {
        _id: "$items.productId",
        name: { $last: "$items.productName" },
        slug: { $last: "$items.productSlug" },
        image: { $last: "$items.image" },
        units: { $sum: keptUnits("$items") },
        // A partly returned line counts only the units that stayed sold.
        revenue: { $sum: { $round: [{ $divide: [{ $multiply: ["$items.lineTotal", keptUnits("$items")] }, "$items.quantity"] }, 0] } },
      },
    },
    { $sort: { units: -1, revenue: -1 } },
    { $limit: limit },
    { $project: { _id: 0, productId: "$_id", name: 1, slug: 1, image: 1, units: 1, revenue: 1 } },
  ]);

const lowStock = async () => {
  const [count, variants] = await Promise.all([
    ProductVariant.countDocuments(LOW_STOCK),
    ProductVariant.find(LOW_STOCK)
      .sort({ stock: 1, sku: 1 })
      .limit(5)
      .select("sku stock lowStockThreshold productId")
      .populate({ path: "productId", select: "name" })
      .lean(),
  ]);

  return {
    count,
    items: variants.map((variant) => ({
      variantId: variant._id,
      sku: variant.sku,
      productName: variant.productId?.name ?? null,
      stock: variant.stock,
      lowStockThreshold: variant.lowStockThreshold,
    })),
  };
};

/**
 * Work waiting on the store: COD orders to confirm, then to pack, then to
 * ship, reviews and gallery photos to moderate, and support requests
 * waiting for a reply.
 */
const needsAction = async () => {
  const [toConfirm, toPack, toShip, awaitingPayment, reviewsToModerate, photosToModerate, supportWaiting, returns] = await Promise.all([
    Order.countDocuments({ orderStatus: "pending", paymentMethod: "cod" }),
    Order.countDocuments({ orderStatus: "confirmed" }),
    Order.countDocuments({ orderStatus: "processing" }),
    Order.countDocuments({ orderStatus: "pending", paymentMethod: "mock", paymentStatus: { $ne: "paid" } }),
    Review.countDocuments({ status: "pending" }),
    GalleryPhoto.countDocuments({ status: "pending" }),
    supportService.countWaiting(),
    returnService.countOpen(),
  ]);
  return {
    toConfirm,
    toPack,
    toShip,
    awaitingPayment,
    reviewsToModerate,
    photosToModerate,
    supportWaiting,
    // Return requests to decide, and approved ones whose parcel is on its way back.
    returnsToDecide: returns.requested,
    returnsToReceive: returns.approved,
  };
};

const recentOrders = async () => {
  const orders = await Order.find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(6)
    .select("orderNumber createdAt orderStatus paymentStatus paymentMethod total userId")
    .populate({ path: "userId", select: "name email phone" })
    .lean();

  return orders.map((order) => ({
    _id: order._id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    total: order.total,
    customer: order.userId ? { name: order.userId.name, email: order.userId.email, phone: order.userId.phone } : null,
  }));
};

/**
 * Everything the admin home shows, in one request. "Today" and the 30-day
 * windows are Indian calendar days.
 */
const getDashboard = async (now = new Date()) => {
  const today = istDateString(now);
  const tomorrowStart = istDayStart(addDays(today, 1));
  const last30Start = istDayStart(addDays(today, -29));
  const previous30Start = istDayStart(addDays(today, -59));

  const [todaySales, last7, last30, previous30, byDay, products, stock, actions, recent, customers, newCustomers] =
    await Promise.all([
      salesBetween(istDayStart(today), tomorrowStart),
      salesBetween(istDayStart(addDays(today, -6)), tomorrowStart),
      salesBetween(last30Start, tomorrowStart),
      salesBetween(previous30Start, last30Start),
      revenueByDay(addDays(today, -29), today),
      topProducts(last30Start, tomorrowStart),
      lowStock(),
      needsAction(),
      recentOrders(),
      // Accounts only: a guest checkout (D44) is not a sign-up.
      User.countDocuments({ role: "customer", isGuest: { $ne: true } }),
      User.countDocuments({ role: "customer", isGuest: { $ne: true }, createdAt: { $gte: last30Start } }),
    ]);

  return {
    today,
    sales: {
      today: todaySales,
      last7Days: last7,
      last30Days: {
        ...last30,
        averageOrderValue: averageOrder(last30.revenue, last30.orders),
        revenueChange: change(last30.revenue, previous30.revenue),
        ordersChange: change(last30.orders, previous30.orders),
      },
    },
    revenueByDay: byDay,
    topProducts: products,
    lowStock: stock,
    needsAction: actions,
    recentOrders: recent,
    customers: { total: customers, newLast30Days: newCustomers },
  };
};

module.exports = { getDashboard, revenueByDay, topProducts };
