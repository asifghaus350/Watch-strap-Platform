const ProductVariant = require("../../models/ProductVariant");
const commerce = require("../../config/commerce");
const { getShippingRules } = require("../settings/settings.service");
const promotionService = require("../promotions/promotion.service");
const bundleService = require("../bundles/bundle.service");
const { evaluate, afterCoupon } = require("../promotions/promotion.engine");

/**
 * Why a line cannot be bought right now. The line stays in the cart so the
 * customer sees what happened, but it is left out of the totals.
 */
const ISSUES = {
  UNAVAILABLE: "unavailable", // variant or product deactivated / removed
  OUT_OF_STOCK: "out_of_stock",
  LIMITED_STOCK: "limited_stock", // quantity is more than the stock left
};

const { DIAL_COLOURS } = require("../../constants/watches");

const DIAL = new Map(DIAL_COLOURS.map((colour) => [colour.value, colour]));

/** A watch's dial colour reads like a strap colour in the cart: "Blue dial". */
const colourOf = (variant) => {
  if (variant?.productKind === "watch") {
    const dial = DIAL.get(variant.dialColour);
    return dial ? { name: `${dial.label} dial`, hexCode: dial.hex } : null;
  }
  return variant?.colorId ? { name: variant.colorId.name, hexCode: variant.colorId.hexCode } : null;
};

const VARIANT_POPULATE = [
  { path: "productId", select: "name slug images isActive categoryIds collectionIds kind condition" },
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
    // Watch Reborn (M11): watches link to their own page.
    kind: variant?.productKind === "watch" ? "watch" : "strap",
    condition: variant?.productKind === "watch" ? product?.condition ?? null : null,
    sku: variant?.sku ?? null,
    image: variant?.images?.[0] || product?.images?.[0] || null,
    color: colourOf(variant),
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

const NO_PROMOTIONS = { discount: 0, applied: [], freeShipping: null, hints: [] };

/**
 * Totals for priced lines:
 *   subtotal - promotion discount - coupon discount + shipping.
 * Promotions come first and the coupon applies to what is left. Shipping
 * is charged on the amount after both discounts (so discounts can take an
 * order back under the free-shipping threshold), unless a free-shipping
 * promotion applies.
 */
const buildSummary = (lines, rules, { promotions = NO_PROMOTIONS, discount = 0, coupon = null } = {}) => {
  const buyable = lines.filter((line) => !line.issue);
  const subtotal = buyable.reduce((sum, line) => sum + line.lineTotal, 0);
  const promotionDiscount = Math.min(promotions.discount, subtotal);
  const afterPromotions = subtotal - promotionDiscount;
  const safeDiscount = Math.min(discount, afterPromotions);
  const afterDiscount = afterPromotions - safeDiscount;
  const freeByPromotion = Boolean(promotions.freeShipping) && subtotal > 0;
  const shipping = freeByPromotion ? 0 : shippingFor(afterDiscount, rules);

  return {
    itemCount: buyable.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    promotionDiscount,
    promotions: promotions.applied,
    promotionHints: promotions.hints,
    discount: safeDiscount,
    coupon,
    shipping,
    tax: 0, // prices are GST-inclusive
    total: afterDiscount + shipping,
    freeShippingThreshold: rules.freeShippingThreshold,
    amountToFreeShipping:
      subtotal > 0 && !freeByPromotion ? Math.max(0, rules.freeShippingThreshold - afterDiscount) : 0,
    hasIssues: lines.some((line) => line.issue),
  };
};

/**
 * Runs the promotion engine for priced lines, with the live sets as offers
 * of type "set" next to the promotions. Signup offers need to know
 * whether a signed-in customer has ordered before; guests never get them.
 * A gift is offered only while one can be spared after the quantity of the
 * same variant already in the cart.
 */
const applyPromotions = async (lines, byId, { userId, guestEmail } = {}) => {
  const [promotions, sets] = await Promise.all([promotionService.getLivePromotions(), bundleService.getLiveSets()]);
  // Per-customer limits: an account by its orders, a guest checkout by its
  // email (D44); a cart preview without either is checked at checkout.
  const usedUp = await promotionService.usedUpBy({ userId, guestEmail }, promotions);
  const live = [...promotions.filter((promotion) => !usedUp.has(String(promotion._id))), ...sets];
  const buyable = lines.filter((line) => !line.issue);
  if (!live.length || !buyable.length) return { ...NO_PROMOTIONS, gift: null };

  const giftIds = live
    .filter((promotion) => promotion.type === "free_gift" && promotion.giftVariantId)
    .map((promotion) => promotion.giftVariantId);
  const gifts = giftIds.length
    ? await ProductVariant.find({ _id: { $in: giftIds } }).populate(VARIANT_POPULATE).lean()
    : [];
  const giftById = new Map(gifts.map((variant) => [String(variant._id), variant]));
  const inCart = (variantId) =>
    buyable.filter((line) => line.variantId === variantId).reduce((sum, line) => sum + line.quantity, 0);

  const result = evaluate({
    lines: buyable.map((line) => {
      const product = byId.get(line.variantId)?.productId;
      return {
        productId: line.product._id,
        kind: line.kind,
        categoryIds: product?.categoryIds ?? [],
        collectionIds: product?.collectionIds ?? [],
        unitPrice: line.unitPrice,
        quantity: line.quantity,
      };
    }),
    promotions: live,
    context: { signedIn: Boolean(userId), isFirstOrder: userId ? await promotionService.isFirstOrder(userId) : false },
    giftAvailable: (variantId) => {
      const variant = giftById.get(variantId);
      return isPurchasable(variant) && variant.stock - inCart(variantId) >= 1;
    },
  });

  // The gift as a line at ₹0, so checkout takes its stock like any other.
  const gift = result.gift
    ? {
        ...toLine({ variantId: result.gift.variantId, quantity: 1 }, giftById.get(result.gift.variantId)),
        unitPrice: 0,
        lineTotal: 0,
        isGift: true,
        promotionId: result.gift.promotionId,
        promotionTitle: result.gift.title,
      }
    : null;

  return { ...result, gift };
};

/**
 * Prices cart items from the live catalog. Used by the customer cart, the
 * guest-cart preview, the checkout quote and order creation, so every
 * total the customer sees is calculated the same way.
 *
 * @param {Array<{ variantId, quantity }>} items
 */
const priceItems = async (items, { userId, guestEmail } = {}) => {
  const ids = items.map((item) => item.variantId);
  const variants = await ProductVariant.find({ _id: { $in: ids } }).populate(VARIANT_POPULATE).lean();
  const byId = new Map(variants.map((variant) => [String(variant._id), variant]));

  const lines = items.map((item) => toLine(item, byId.get(String(item.variantId))));
  const rules = await getShippingRules();
  // A guest checkout is not signed in: no signup offers.
  const promotions = await applyPromotions(lines, byId, { userId, guestEmail });

  return withContext(
    { items: lines, gift: promotions.gift, summary: buildSummary(lines, rules, { promotions }) },
    { rules, promotions }
  );
};

/**
 * Keeps the shipping rules and promotion result a cart was priced with
 * next to it, without putting them in API responses (non-enumerable), so
 * a coupon re-total uses exactly the same inputs.
 */
const withContext = (priced, context) =>
  Object.defineProperty(priced, "context", { value: context, enumerable: false });

/**
 * Re-totals a priced cart with a coupon discount (applied after promotions).
 * A free gift or free-shipping offer whose minimum the coupon takes the
 * order under is dropped, with a hint saying how much more to add.
 * @param {{ items, gift, summary }} priced
 * @param {{ discount: number, coupon: object }} applied
 */
const withDiscount = (priced, { discount, coupon }) => {
  const { subtotal, promotionDiscount } = priced.summary;
  const promotions = afterCoupon(priced.context.promotions, {
    couponDiscount: discount,
    afterPromotions: subtotal - promotionDiscount,
  });
  const gift = priced.gift && !promotions.dropped.includes(priced.gift.promotionId) ? priced.gift : null;

  return withContext(
    {
      items: priced.items,
      gift,
      summary: buildSummary(priced.items, priced.context.rules, { promotions, discount, coupon }),
    },
    { ...priced.context, promotions }
  );
};

module.exports = {
  ISSUES,
  VARIANT_POPULATE,
  isPurchasable,
  maxBuyable,
  priceItems,
  withDiscount,
};
