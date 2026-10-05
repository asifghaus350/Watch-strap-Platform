const ProductVariant = require("../../models/ProductVariant");
const commerce = require("../../config/commerce");
const { getShippingRules } = require("../settings/settings.service");

/**
 * Why a line cannot be bought right now. The line stays in the cart so the
 * customer sees what happened, but it is left out of the totals.
 */
const ISSUES = {
  UNAVAILABLE: "unavailable", // variant or product deactivated / removed
  OUT_OF_STOCK: "out_of_stock",
  LIMITED_STOCK: "limited_stock", // quantity is more than the stock left
};

const VARIANT_POPULATE = [
  { path: "productId", select: "name slug images isActive" },
  { path: "colorId", select: "name hexCode" },
  { path: "lugWidthId", select: "label" },
  { path: "materialId", select: "name" },
];

/** Most units of a variant that can be bought right now. */
const maxBuyable = (variant) => Math.max(0, Math.min(variant.stock, commerce.maxQuantityPerItem));

const isPurchasable = (variant) =>
  Boolean(variant && variant.isActive && variant.productId && variant.productId.isActive);

const issueFor = (variant, quantity) => {
  if (!isPurchasable(variant)) return ISSUES.UNAVAILABLE;
  if (variant.stock <= 0) return ISSUES.OUT_OF_STOCK;
  if (quantity > variant.stock) return ISSUES.LIMITED_STOCK;
  return null;
};

/** Delivery charge from the store's shipping rules (store settings). */
const shippingFor = (subtotal, rules) => {
  if (subtotal === 0) return 0;
  return subtotal >= rules.freeShippingThreshold ? 0 : rules.shippingFee;
};

const toLine = (item, variant) => {
  const issue = issueFor(variant, item.quantity);
  const product = variant?.productId;

  return {
    variantId: String(item.variantId),
    quantity: item.quantity,
    issue,
    product: product ? { _id: product._id, name: product.name, slug: product.slug } : null,
    sku: variant?.sku ?? null,
    image: variant?.images?.[0] || product?.images?.[0] || null,
    color: variant?.colorId ? { name: variant.colorId.name, hexCode: variant.colorId.hexCode } : null,
    material: variant?.materialId?.name ?? null,
    lugWidth: variant?.lugWidthId?.label ?? null,
    strapLength: variant?.strapLength ?? null,
    size: variant ? variant.optionLabel || variant.lugWidthId?.label || null : null,
    unitPrice: variant?.price ?? null,
    compareAtPrice: variant?.compareAtPrice ?? null,
    lineTotal: issue ? 0 : variant.price * item.quantity,
    maxQuantity: variant && isPurchasable(variant) ? maxBuyable(variant) : 0,
  };
};

/**
 * Totals for priced lines. Shipping is charged on the subtotal after the
 * discount, so a coupon can take an order back under the free-shipping
 * threshold.
 */
const buildSummary = (lines, rules, { discount = 0, coupon = null } = {}) => {
  const buyable = lines.filter((line) => !line.issue);
  const subtotal = buyable.reduce((sum, line) => sum + line.lineTotal, 0);
  const safeDiscount = Math.min(discount, subtotal);
  const afterDiscount = subtotal - safeDiscount;
  const shipping = shippingFor(afterDiscount, rules);

  return {
    itemCount: buyable.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    discount: safeDiscount,
    coupon,
    shipping,
    tax: 0, // prices are GST-inclusive
    total: afterDiscount + shipping,
    freeShippingThreshold: rules.freeShippingThreshold,
    amountToFreeShipping: subtotal > 0 ? Math.max(0, rules.freeShippingThreshold - afterDiscount) : 0,
    hasIssues: lines.some((line) => line.issue),
  };
};

/**
 * Prices cart items from the live catalog. Used by the customer cart, the
 * guest-cart preview, the checkout quote and order creation, so every
 * total the customer sees is calculated the same way.
 *
 * @param {Array<{ variantId, quantity }>} items
 */
const priceItems = async (items) => {
  const ids = items.map((item) => item.variantId);
  const variants = await ProductVariant.find({ _id: { $in: ids } }).populate(VARIANT_POPULATE).lean();
  const byId = new Map(variants.map((variant) => [String(variant._id), variant]));

  const lines = items.map((item) => toLine(item, byId.get(String(item.variantId))));
  const rules = await getShippingRules();

  return withRules({ items: lines, summary: buildSummary(lines, rules) }, rules);
};

/**
 * Keeps the shipping rules a cart was priced with next to it, without
 * putting them in API responses (non-enumerable), so a discount re-total
 * uses the same rules.
 */
const withRules = (priced, rules) => Object.defineProperty(priced, "rules", { value: rules, enumerable: false });

/**
 * Re-totals a priced cart with a coupon discount.
 * @param {{ items, summary }} priced
 * @param {{ discount: number, coupon: object }} applied
 */
const withDiscount = (priced, { discount, coupon }) =>
  withRules({ items: priced.items, summary: buildSummary(priced.items, priced.rules, { discount, coupon }) }, priced.rules);

module.exports = {
  ISSUES,
  VARIANT_POPULATE,
  isPurchasable,
  maxBuyable,
  priceItems,
  withDiscount,
};
