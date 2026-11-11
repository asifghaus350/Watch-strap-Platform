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
 * - Free shipping and a free gift can come on top of that discount. Their
 *   minimum counts what the customer pays: the in-scope amount after the
 *   discount offer's share on those lines (so a set or second-strap
 *   discount can take a cart back under "free gift over ₹4,999").
 *   `thresholds` keeps that amount so pricing.js can check it again after
 *   a coupon.
 * - Unit-based offers sort the eligible units from dearest to cheapest
 *   and group them, so the discount always lands on the cheaper straps.
 * - Percentage discounts are rounded down to whole rupees, like coupons.
 * - A set (modules/bundles) is a discount offer too: every complete set
 *   (one strap of each of its products) costs the set price, and it
 *   competes with the other discount offers.
 */

const ids = (list = []) => list.map(String);

/**
 * Is this offer for this kind of product (M11)? Offers are for straps
 * unless they say watches or both; sets are straps.
 */
const forKind = (offer, kind = "strap") => {
  const appliesTo = offer.appliesTo || "straps";
  return appliesTo === "both" || (appliesTo === "watches") === (kind === "watch");
};

/** Does this cart line count for the offer? Empty scope: everything of its kind. */
const inScope = (promotion, line) => {
  if (!forKind(promotion, line.kind)) return false;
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

/** Discount offers compete with each other; only the best one applies. */
const isDiscount = (promotion) => promotion.type === "set" || DISCOUNT_PROMOTION_TYPES.includes(promotion.type);

/**
 * The complete sets in these lines: one unit of each of the set's
 * products per set, dearest units first, so the saving is the largest.
 */
const setsOf = (promotion, lines) => {
  const perProduct = ids(promotion.scope?.productIds).map((id) => unitsOf(lines.filter((line) => String(line.productId) === id)));
  if (!perProduct.length) return [];
  const count = Math.min(...perProduct.map((units) => units.length));
  return Array.from({ length: count }, (_, index) => perProduct.map((units) => units[index]));
};

/** How much the offer takes off these units (0 when it does not apply). */
const discountFor = (promotion, units, context, lines = []) => {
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

    case "set":
      return setsOf(promotion, lines).reduce((sum, set) => {
        const total = set.reduce((inner, price) => inner + price, 0);
        return sum + Math.max(0, total - promotion.setPrice);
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

/** "Add the Steel Buckle to get: Weekend set", for a set that is not complete yet. */
const setHint = (promotion, lines) => {
  const present = new Set(lines.map((line) => String(line.productId)));
  const missing = ids(promotion.scope?.productIds).filter((id) => !present.has(id));
  if (!missing.length) return null;
  const names = missing.map((id) => promotion.productNames?.[id]).filter(Boolean);
  const what = names.length === missing.length ? names.join(" and ") : `${missing.length} more ${missing.length === 1 ? "strap" : "straps"}`;
  return `Add ${what} to get: ${promotion.title}`;
};

/** A nudge for an offer the cart almost qualifies for, or null. */
const hintFor = (promotion, units, eligibleSubtotal, context, lines = [], cart = lines) => {
  if (!units.length) return null;
  if (promotion.type === "set") return setHint(promotion, lines);
  // Only a signed-in customer's first order can use a signup offer.
  if (promotion.type === "signup" && (!context.signedIn || !context.isFirstOrder)) return null;

  const missingAmount = promotion.minSubtotal - eligibleSubtotal;
  // With a watch and a strap in the cart, say which of them counts (M11).
  const appliesTo = promotion.appliesTo || "straps";
  const mixed = appliesTo !== "both" && cart.some((line) => !forKind(promotion, line.kind));
  const of = mixed ? ` of ${appliesTo}` : "";
  if (missingAmount > 0) return `Add ${formatRupees(missingAmount)} more${of} to get: ${promotion.title}`;

  const needed = unitsNeeded(promotion);
  if (needed && units.length < needed) {
    const more = needed - units.length;
    return `Add ${more} more ${more === 1 ? "strap" : "straps"} to get: ${promotion.title}`;
  }
  return null;
};

const byPriority = (a, b) => (a.priority ?? 10) - (b.priority ?? 10);

const totalOf = (lines) => lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

/** Offers whose minimum is checked on the amount after the discount offer. */
const isPerk = (promotion) => promotion.type === "free_shipping" || promotion.type === "free_gift";

/**
 * The discount offer that saves the most (ties: lower priority number),
 * with the lines it was worked out on.
 */
const bestDiscount = (sorted, lines, context) => {
  let best = null;
  for (const promotion of sorted.filter(isDiscount)) {
    const eligible = lines.filter((line) => inScope(promotion, line));
    const units = unitsOf(eligible);
    const eligibleSubtotal = units.reduce((sum, price) => sum + price, 0);
    if (!units.length || eligibleSubtotal < (promotion.minSubtotal || 0)) continue;
    const discount = Math.min(discountFor(promotion, units, context, eligible), eligibleSubtotal);
    if (discount > 0 && (!best || discount > best.discount)) {
      best = { promotionId: String(promotion._id), title: promotion.title, type: promotion.type, discount, lines: eligible };
    }
  }
  return best;
};

/** The part of the discount that falls on these lines, shared by value. */
const discountShare = (best, eligible) => {
  if (!best) return 0;
  const base = totalOf(best.lines);
  const overlap = totalOf(eligible.filter((line) => best.lines.includes(line)));
  return base ? Math.round((best.discount * overlap) / base) : 0;
};

/**
 * @param {object} input
 * @param {Array<{ productId, categoryIds, collectionIds, unitPrice, quantity }>} input.lines buyable lines only
 * @param {Array<object>} input.promotions offers that are live now
 * @param {{ signedIn: boolean, isFirstOrder: boolean }} input.context
 * @param {(variantId: string) => boolean} [input.giftAvailable] whether a gift variant can be given
 * @returns {{ discount, applied, freeShipping, gift, hints, thresholds }}
 *   thresholds: { gift?, freeShipping? } as { minSubtotal, amount }, the
 *   in-scope amount after the discount offer that met the minimum.
 */
const evaluate = ({ lines, promotions, context, giftAvailable = () => true }) => {
  const result = { discount: 0, applied: [], freeShipping: null, gift: null, hints: [], thresholds: {} };
  const sorted = [...promotions].sort(byPriority);
  const best = bestDiscount(sorted, lines, context);

  for (const promotion of sorted) {
    const eligible = lines.filter((line) => inScope(promotion, line));
    const units = unitsOf(eligible);
    const eligibleSubtotal = units.reduce((sum, price) => sum + price, 0);
    // Free shipping and gifts count what is paid for these lines after the discount offer.
    const amount = isPerk(promotion) ? eligibleSubtotal - discountShare(best, eligible) : eligibleSubtotal;
    const minSubtotal = promotion.minSubtotal || 0;
    const meetsMinimum = units.length > 0 && amount >= minSubtotal;
    const summary = { promotionId: String(promotion._id), title: promotion.title, type: promotion.type };

    if (promotion.type === "free_shipping") {
      if (meetsMinimum && !result.freeShipping) {
        result.freeShipping = summary;
        result.thresholds.freeShipping = { minSubtotal, amount };
      }
    } else if (promotion.type === "free_gift") {
      if (meetsMinimum && !result.gift && promotion.giftVariantId && giftAvailable(String(promotion.giftVariantId))) {
        result.gift = { ...summary, variantId: String(promotion.giftVariantId) };
        result.thresholds.gift = { minSubtotal, amount };
      }
    }

    const qualified =
      (isDiscount(promotion) && meetsMinimum && discountFor(promotion, units, context, eligible) > 0) ||
      (promotion.type === "free_shipping" && meetsMinimum) ||
      (promotion.type === "free_gift" && meetsMinimum);
    if (!qualified) {
      const message = hintFor(promotion, units, amount, context, eligible, lines);
      if (message) result.hints.push({ promotionId: summary.promotionId, title: promotion.title, message });
    }
  }

  if (best) {
    const { lines: _lines, ...applied } = best;
    result.discount = best.discount;
    result.applied.push(applied);
  }
  if (result.freeShipping) result.applied.push({ ...result.freeShipping, discount: 0 });
  if (result.gift) result.applied.push({ promotionId: result.gift.promotionId, title: result.gift.title, type: "free_gift", discount: 0 });
  result.hints = result.hints.slice(0, 2);

  return result;
};

/**
 * After a coupon (pricing.js): takes away free shipping or the gift when
 * the coupon brings their amount under the minimum. The coupon is shared
 * over the order by value. Returns a new result; `dropped` lists the
 * promotion ids taken away.
 */
const afterCoupon = (result, { couponDiscount, afterPromotions }) => {
  if (!couponDiscount || !afterPromotions) return { ...result, dropped: [] };
  const paid = ({ amount }) => amount - Math.round((couponDiscount * amount) / afterPromotions);
  const dropped = [];
  const hints = [...result.hints];
  const next = { ...result };

  for (const key of ["freeShipping", "gift"]) {
    const check = result.thresholds?.[key];
    if (!result[key] || !check) continue;
    const left = paid(check);
    if (left >= check.minSubtotal) continue;
    dropped.push(result[key].promotionId);
    next[key] = null;
    hints.unshift({
      promotionId: result[key].promotionId,
      title: result[key].title,
      message: `Add ${formatRupees(check.minSubtotal - left)} more to get: ${result[key].title}`,
    });
  }

  next.applied = result.applied.filter((item) => !(dropped.includes(item.promotionId) && isPerk(item)));
  next.hints = hints.slice(0, 2);
  next.dropped = dropped;
  return next;
};

module.exports = { evaluate, afterCoupon, inScope, forKind };
