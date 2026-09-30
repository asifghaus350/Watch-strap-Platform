/**
 * Which orders count as sales in the dashboard and reports:
 * - not cancelled or returned
 * - cash on delivery orders as soon as they are placed
 * - online orders only once their payment went through (an unpaid online
 *   order may never be paid)
 */
const COUNTED_ORDERS = {
  orderStatus: { $nin: ["cancelled", "returned"] },
  $or: [{ paymentMethod: "cod" }, { paymentStatus: "paid" }],
};

/** Average order value in paise, rounded to whole rupees. */
const averageOrder = (revenue, orders) => (orders ? Math.round(revenue / orders / 100) * 100 : 0);

module.exports = { COUNTED_ORDERS, averageOrder };
