/**
 * Shared enum values. Models, validators and services import from here
 * so the allowed values are defined in exactly one place.
 */
const USER_ROLES = Object.freeze(["customer", "admin"]);

/**
 * strapType: leather, sailcloth, rubber... (every product needs one)
 * device:    Apple Watch straps, Garmin straps... (menu grouping)
 * Materials and collections have their own collections, so they are not
 * category types.
 */
const CATEGORY_TYPES = Object.freeze(["strapType", "device"]);

const LUG_WIDTH_UNITS = Object.freeze(["mm"]);

const WATCH_BRAND_TYPES = Object.freeze(["smart", "traditional"]);

/**
 * How Find My Strap resolves straps for a brand:
 * - lugWidth: any strap whose lug width equals the watch size's lug width
 *   (traditional watches; no mapping rows needed)
 * - explicit: only straps with a CompatibilityMapping row
 *   (proprietary fittings such as Apple Watch or Garmin QuickFit)
 */
const COMPATIBILITY_MODES = Object.freeze(["lugWidth", "explicit"]);

/**
 * How a strap attaches to a watch:
 * - standard:    spring bars; fits any watch with the same lug width
 * - proprietary: brand-specific connector (Apple Watch, Samsung...);
 *                only fits the watches it is explicitly mapped to
 */
const STRAP_FITTINGS = Object.freeze(["standard", "proprietary"]);

const DEFAULT_COMPATIBILITY_MODE = Object.freeze({
  smart: "explicit",
  traditional: "lugWidth",
});

const ORDER_STATUSES = Object.freeze([
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
]);

/**
 * The order lifecycle: which status can follow which. cancelled and
 * returned are terminal. Side effects (stock, refunds) live in the order
 * service.
 */
const ORDER_TRANSITIONS = Object.freeze({
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
});

// Statuses from which the customer may still cancel their own order.
const CUSTOMER_CANCELLABLE = Object.freeze(["pending", "confirmed"]);

const PAYMENT_STATUSES = Object.freeze(["pending", "paid", "failed", "refunded"]);

// cod = cash on delivery; mock = simulated online payment (no real gateway).
const PAYMENT_METHODS = Object.freeze(["cod", "mock"]);

const INVENTORY_TXN_TYPES = Object.freeze(["sale", "cancellation", "return", "adjustment", "restock"]);

const DISCOUNT_TYPES = Object.freeze(["percentage", "fixed"]);

/**
 * pending:  waiting for an admin, not shown
 * approved: shown on the product page and counted in its rating
 * rejected: refused at moderation (e.g. not about the strap)
 * hidden:   was approved, taken down later
 */
const REVIEW_STATUSES = Object.freeze(["pending", "approved", "rejected", "hidden"]);

/**
 * Homepage sections the storefront knows how to draw. Admins choose their
 * order, visibility and headings in store settings; a type that is not in
 * this list cannot be added.
 */
const HOMEPAGE_SECTION_TYPES = Object.freeze([
  "hero",
  "strap_types",
  "best_sellers",
  "lug_widths",
  "new_arrivals",
  "smartwatch_brands",
  "craft_story",
  "on_sale",
  "trust",
]);

// Sections that list products and accept a `limit`.
const PRODUCT_SECTION_TYPES = Object.freeze(["best_sellers", "new_arrivals", "on_sale"]);

module.exports = {
  HOMEPAGE_SECTION_TYPES,
  PRODUCT_SECTION_TYPES,
  USER_ROLES,
  CATEGORY_TYPES,
  LUG_WIDTH_UNITS,
  WATCH_BRAND_TYPES,
  COMPATIBILITY_MODES,
  STRAP_FITTINGS,
  DEFAULT_COMPATIBILITY_MODE,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  CUSTOMER_CANCELLABLE,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  INVENTORY_TXN_TYPES,
  DISCOUNT_TYPES,
  REVIEW_STATUSES,
};
