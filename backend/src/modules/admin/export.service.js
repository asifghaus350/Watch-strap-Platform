const Order = require("../../models/Order");
const ProductVariant = require("../../models/ProductVariant");
const Subscriber = require("../../models/Subscriber");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { istDateString } = require("../../utils/indiaTime");
const { toCsv, rupees } = require("../../utils/csv");
const { userFilter, orderStats, withStats } = require("../users/user.service");
const { inventoryFilter } = require("../inventory/inventory.service");
const { resolveRange } = require("./report.service");

// A spreadsheet is the wrong tool past this; ask for a narrower filter.
const MAX_ROWS = 50000;

const day = (date) => (date ? istDateString(new Date(date)) : "");

/** Loads the rows, refusing exports too big for one file. */
const loadRows = async (query, label) => {
  const rows = await query.limit(MAX_ROWS + 1).lean();
  if (rows.length > MAX_ROWS) {
    throw new AppError(`More than ${MAX_ROWS.toLocaleString("en-IN")} ${label}. Narrow the filters and export again.`, 413);
  }
  return rows;
};

const file = (name, columns, rows, now) => ({
  filename: `${name}-${istDateString(now)}.csv`,
  body: toCsv(columns, rows),
  count: rows.length,
});

const CUSTOMER_COLUMNS = [
  ["Name", (user) => user.name],
  ["Email", (user) => user.email],
  ["Mobile", (user) => user.phone],
  ["Role", (user) => (user.isGuest ? "guest" : user.role)],
  ["Active", (user) => (user.isActive ? "yes" : "no")],
  ["Joined (IST)", (user) => day(user.createdAt)],
  ["Last sign-in (IST)", (user) => day(user.lastLoginAt)],
  ["Orders", (user) => user.orderCount],
  ["Spent (INR)", (user) => rupees(user.totalSpent)],
  ["Last order (IST)", (user) => day(user.lastOrderAt)],
];

/** Accounts with the same filters as Admin → Customers, newest first. "Spent" counts sales only. */
const customersCsv = async ({ search, role, isActive }, now = new Date()) => {
  const users = await loadRows(
    User.find(userFilter({ search, role, isActive })).sort({ createdAt: -1, _id: -1 }).select("name email phone role isActive lastLoginAt createdAt isGuest guestEmail"),
    "accounts"
  );
  const stats = await orderStats(users.map((user) => user._id));
  return file("customers", CUSTOMER_COLUMNS, users.map((user) => withStats(user, stats)), now);
};

const stockState = (variant) => (variant.stock <= 0 ? "out of stock" : variant.stock <= variant.lowStockThreshold ? "low" : "in stock");

const INVENTORY_COLUMNS = [
  ["SKU", (variant) => variant.sku],
  ["Product", (variant) => variant.productId?.name],
  ["Colour", (variant) => variant.colorId?.name],
  ["Size or lug width", (variant) => variant.optionLabel || variant.lugWidthId?.label],
  ["Stock", (variant) => variant.stock],
  ["Low-stock alert at", (variant) => variant.lowStockThreshold],
  ["Stock state", stockState],
  ["Price (INR)", (variant) => rupees(variant.price)],
  ["Was price (INR)", (variant) => rupees(variant.compareAtPrice)],
  ["Active", (variant) => (variant.isActive && variant.productId?.isActive !== false ? "yes" : "no")],
];

/** Every variant with the same filters as Admin → Inventory, lowest stock first. */
const inventoryCsv = async ({ lowStock, outOfStock, search }, now = new Date()) => {
  const variants = await loadRows(
    ProductVariant.find(await inventoryFilter({ lowStock, outOfStock, search }))
      .sort({ stock: 1, sku: 1 })
      .select("productId sku stock lowStockThreshold isActive optionLabel price compareAtPrice lugWidthId colorId")
      .populate([
        { path: "productId", select: "name isActive" },
        { path: "lugWidthId", select: "label" },
        { path: "colorId", select: "name" },
      ]),
    "variants"
  );
  return file("inventory", INVENTORY_COLUMNS, variants, now);
};

const SUBSCRIBER_COLUMNS = [
  ["Email", (row) => row.email],
  ["Status", (row) => row.status],
  ["Signed up from", (row) => row.source],
  ["Subscribed (IST)", (row) => day(row.subscribedAt)],
  ["Unsubscribed (IST)", (row) => (row.status === "unsubscribed" ? day(row.unsubscribedAt) : "")],
];

/** Newsletter subscribers, newest first; `status` narrows to subscribed or unsubscribed. */
const subscribersCsv = async ({ status }, now = new Date()) => {
  const rows = await loadRows(Subscriber.find(status ? { status } : {}).sort({ subscribedAt: -1, _id: -1 }), "subscribers");
  return file("newsletter-subscribers", SUBSCRIBER_COLUMNS, rows, now);
};

const PROMOTION_USAGE_COLUMNS = [
  ["Date (IST)", (row) => day(row.createdAt)],
  ["Order number", (row) => row.orderNumber],
  ["Order status", (row) => row.orderStatus],
  ["Promotion", (row) => row.promotion.title],
  ["Type", (row) => row.promotion.type],
  ["Promotion discount (INR)", (row) => rupees(row.promotion.discount)],
  ["Free gift", (row) => row.gift],
  ["Order subtotal (INR)", (row) => rupees(row.subtotal)],
  ["Order total (INR)", (row) => rupees(row.total)],
  ["Customer", (row) => row.userId?.name],
];

/**
 * One row per promotion used by an order in the period (Indian days, like
 * the sales report), oldest first. `promotionId` narrows to one offer.
 */
const promotionUsageCsv = async ({ from, to, promotionId }, now = new Date()) => {
  const range = resolveRange({ from, to }, now);
  const filter = { createdAt: { $gte: range.start, $lt: range.end }, "promotions.0": { $exists: true } };
  if (promotionId) filter["promotions.promotionId"] = promotionId;

  const orders = await loadRows(
    Order.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .select("orderNumber createdAt orderStatus promotions subtotal total items.productName items.isGift userId")
      .populate({ path: "userId", select: "name" }),
    "orders"
  );

  const rows = orders.flatMap((order) =>
    order.promotions
      .filter((promotion) => !promotionId || String(promotion.promotionId) === String(promotionId))
      .map((promotion) => ({
        ...order,
        promotion,
        gift: promotion.type === "free_gift" ? order.items.filter((item) => item.isGift).map((item) => item.productName).join("; ") : "",
      }))
  );

  return {
    filename: `promotion-usage-${range.from}-to-${range.to}.csv`,
    body: toCsv(PROMOTION_USAGE_COLUMNS, rows),
    count: rows.length,
  };
};

module.exports = { MAX_ROWS, customersCsv, inventoryCsv, subscribersCsv, promotionUsageCsv };
