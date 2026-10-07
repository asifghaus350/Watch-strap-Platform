const { DISCOUNT_PROMOTION_TYPES } = require("../../constants/enums");
const { formatRupees } = require("../../utils/money");

/**
 * The promotion engine: given a cart and the offers that are live, works
 * out which offers apply. Pure (no database), so every rule is easy to
 * test; promotion.service loads the inputs.
 *
 * Rules:
 * - Only the discount offer that saves the customer the most applies
 *   (ties go to the lower priority number). Offers never stack on the
 *   same strap.
 * - Free shipping and a free gift can come on top of that discount.
 * - Unit-based offers sort the eligible units from dearest to cheapest
 *   and group them, so the discount always lands on the cheaper straps.
 * - Percentage discounts are rounded down to whole rupees, like coupons.
 */

const ids = (list = []) => list.map(String);

/** Does this cart line count for the offer? Empty scope: everything. */
const inScope = (promotion, line) => {
  const { categoryIds = [], collectionIds = [], productIds = [] } = promotion.scope || {};
  if (!categoryIds.length && !collectionIds.length && !productIds.length) return true;
  return (
    ids(productIds).includes(String(line.productId)) ||
    ids(line.categoryIds).some((id) => ids(categoryIds).includes(id)) ||
    ids(line.collectionIds).some((id) => ids(collectionIds).includes(id))
  );
};

/** One entry per unit, dearest first. */
const unitsOf = (lines) =>
  lines
    .flatMap((line) => Array.from({ length: line.quantity }, () => line.unitPrice))
    .sort((a, b) => b - a);

const percentOf = (amount, percent) => Math.floor((amount * percent) / 100 / 100) * 100;

/** Splits units into complete groups of `size`, dearest first. */
const groupsOf = (units, size) => {
  const groups = [];
  for (let start = 0; start + size <= units.length; start += size) groups.push(units.slice(start, start + size));
  return groups;
};

/** How much the offer takes off these units (0 when it does not apply). */
const discountFor = (promotion, units, context) => {
  switch (promotion.type) {
    case "second_item_discount":
      return groupsOf(units, 2).reduce((sum, [, cheaper]) => sum + percentOf(cheaper, promotion.percentOff), 0);

    case "buy_x_get_y": {
      const size = promotion.buyQuantity + promotion.getQuantity;
      return groupsOf(units, size).reduce(
        (sum, group) =>
          sum + group.slice(promotion.buyQuantity).reduce((inner, price) => inner + percentOf(price, promotion.percentOff ?? 100), 0),
        0
      );
    }

    case "bundle":
      return groupsOf(units, promotion.bundleSize).reduce((sum, group) => {
        const total = group.reduce((inner, price) => inner + price, 0);
        return sum + Math.max(0, total - promotion.bundlePrice);
      }, 0);

    case "signup": {
      if (!context.signedIn || !context.isFirstOrder) return 0;
      const raw = percentOf(units.reduce((sum, price) => sum + price, 0), promotion.percentOff);
      return promotion.maxDiscount ? Math.min(raw, promotion.maxDiscount) : raw;
    }

    default:
      return 0;
  }
};

/** Units the offer needs before it gives anything. */
const unitsNeeded = (promotion) =>
  ({
    second_item_discount: 2,
    buy_x_get_y: (promotion.buyQuantity ?? 0) + (promotion.getQuantity ?? 0),
    bundle: promotion.bundleSize,
  })[promotion.type] ?? 0;

/** A nudge for an offer the cart almost qualifies for, or null. */
const hintFor = (promotion, units, eligibleSubtotal, context) => {
  if (!units.length) return null;
  // Only a signed-in customer's first order can use a signup offer.
  if (promotion.type === "signup" && (!context.signedIn || !context.isFirstOrder)) return null;

  const missingAmount = promotion.minSubtotal - eligibleSubtotal;
  if (missingAmount > 0) return `Add ${formatRupees(missingAmount)} more to get: ${promotion.title}`;

  const needed = unitsNeeded(promotion);
  if (needed && units.length < needed) {
    const more = needed - units.length;
    return `Add ${more} more ${more === 1 ? "strap" : "straps"} to get: ${promotion.title}`;
  }
  return null;
};

const byPriority = (a, b) => (a.priority ?? 10) - (b.priority ?? 10);

/**
 * @param {object} input
 * @param {Array<{ productId, categoryIds, collectionIds, unitPrice, quantity }>} input.lines buyable lines only
 * @param {Array<object>} input.promotions offers that are live now
 * @param {{ signedIn: boolean, isFirstOrder: boolean }} input.context
 * @param {(variantId: string) => boolean} [input.giftAvailable] whether a gift variant can be given
 * @returns {{ discount, applied, freeShipping, gift, hints }}
 */
const evaluate = ({ lines, promotions, context, giftAvailable = () => true }) => {
  const result = { discount: 0, applied: [], freeShipping: null, gift: null, hints: [] };
  const sorted = [...promotions].sort(byPriority);
  let best = null;

  for (const promotion of sorted) {
    const eligible = lines.filter((line) => inScope(promotion, line));
    const units = unitsOf(eligible);
    const eligibleSubtotal = units.reduce((sum, price) => sum + price, 0);
    const meetsMinimum = units.length > 0 && eligibleSubtotal >= (promotion.minSubtotal || 0);
    const summary = { promotionId: String(promotion._id), title: promotion.title, type: promotion.type };

    if (DISCOUNT_PROMOTION_TYPES.includes(promotion.type)) {
      const discount = meetsMinimum ? Math.min(discountFor(promotion, units, context), eligibleSubtotal) : 0;
      if (discount > 0 && (!best || discount > best.discount)) best = { ...summary, discount };
    } else if (promotion.type === "free_shipping") {
      if (meetsMinimum && !result.freeShipping) result.freeShipping = summary;
    } else if (promotion.type === "free_gift") {
      if (meetsMinimum && !result.gift && promotion.giftVariantId && giftAvailable(String(promotion.giftVariantId))) {
        result.gift = { ...summary, variantId: String(promotion.giftVariantId) };
      }
    }

    const qualified =
      (DISCOUNT_PROMOTION_TYPES.includes(promotion.type) && meetsMinimum && discountFor(promotion, units, context) > 0) ||
      (promotion.type === "free_shipping" && meetsMinimum) ||
      (promotion.type === "free_gift" && meetsMinimum);
    if (!qualified) {
      const message = hintFor(promotion, units, eligibleSubtotal, context);
      if (message) result.hints.push({ promotionId: summary.promotionId, title: promotion.title, message });
    }
  }

  if (best) {
    result.discount = best.discount;
    result.applied.push(best);
  }
  if (result.freeShipping) result.applied.push({ ...result.freeShipping, discount: 0 });
  if (result.gift) result.applied.push({ promotionId: result.gift.promotionId, title: result.gift.title, type: "free_gift", discount: 0 });
  result.hints = result.hints.slice(0, 2);

  return result;
};

module.exports = { evaluate, inScope };
