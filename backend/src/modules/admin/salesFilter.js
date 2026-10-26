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

/**
 * What an order brought in once partial returns are paid back (customer
 * item 6): its total less refundedAmount. A wholly returned order is not
 * counted at all.
 */
const NET_TOTAL = { $subtract: ["$total", { $ifNull: ["$refundedAmount", 0] }] };

/** Units of an order line that stayed sold (`line` is "$items" after $unwind, or "$$this"). */
const keptUnits = (line) => ({ $subtract: [`${line}.quantity`, { $ifNull: [`${line}.returnedQuantity`, 0] }] });

/** Average order value in paise, rounded to whole rupees. */
const averageOrder = (revenue, orders) => (orders ? Math.round(revenue / orders / 100) * 100 : 0);

module.exports = { COUNTED_ORDERS, NET_TOTAL, keptUnits, averageOrder };
