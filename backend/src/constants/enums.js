/**
 * Shared enum values. Models, validators and services import from here
 * so the allowed values are defined in exactly one place.
 */
// admin, operations and support are staff (constants/permissions.js, D45).
const USER_ROLES = Object.freeze(["customer", "admin", "operations", "support"]);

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
 * Automatic offers, applied before any coupon:
 * - second_item_discount: in each pair of eligible units, the cheaper one is percentOff
 * - buy_x_get_y:          in each group of buy + get units, the get cheapest are percentOff (100 = free)
 * - bundle:               every bundleSize eligible units cost bundlePrice
 * - signup:               percentOff the customer's first order (up to maxDiscount)
 * - free_shipping:        no delivery charge
 * - free_gift:            one gift variant added at ₹0
 * Only the best of the discount types applies; free shipping and a gift
 * can come on top.
 */
const PROMOTION_TYPES = Object.freeze([
  "second_item_discount",
  "buy_x_get_y",
  "bundle",
  "signup",
  "free_shipping",
  "free_gift",
]);
const DISCOUNT_PROMOTION_TYPES = Object.freeze(["second_item_discount", "buy_x_get_y", "bundle", "signup"]);

/**
 * Pages and blog posts:
 * - draft:     being written, only admins can see it
 * - published: live on the storefront
 * - archived:  taken down, kept for reference
 */
const CMS_STATUSES = Object.freeze(["draft", "published", "archived"]);

/**
 * Where a CMS page is linked: the footer's help column, the policies in the
 * footer's bottom bar, the "Brand guides" list in the Watch brands menu, or
 * nowhere.
 */
const PAGE_PLACEMENTS = Object.freeze(["help", "policy", "guide", "hidden"]);

/** Newsletter subscribers. */
const SUBSCRIBER_STATUSES = Object.freeze(["subscribed", "unsubscribed"]);
const SUBSCRIBER_SOURCES = Object.freeze(["homepage", "footer", "other"]);

/** Back-in-stock alerts: waiting, emailed once restocked, or removed by the customer. */
const STOCK_ALERT_STATUSES = Object.freeze(["waiting", "sent", "cancelled"]);

/** One-time links sent by email. */
const AUTH_TOKEN_PURPOSES = Object.freeze(["password_reset", "email_verify"]);

/** Customer gallery photos: shown only once an admin approves them. */
const GALLERY_STATUSES = Object.freeze(["pending", "approved", "rejected"]);

/**
 * Support requests:
 * - open:        new, or the customer wrote again
 * - in_progress: staff are on it
 * - resolved:    answered; a new customer message opens it again
 */
const SUPPORT_STATUSES = Object.freeze(["open", "in_progress", "resolved"]);

/**
 * Order updates sent to the customer (WhatsApp today). Each event is sent
 * at most once per order and channel.
 * - sent: the provider accepted it
 * - failed: the provider refused it or could not be reached (can be sent again)
 * - logged: no provider set up; development prints it instead
 * - skipped: no provider set up in production, so nothing went out
 */
const ORDER_UPDATE_EVENTS = Object.freeze(["placed", "shipped", "delivered", "cancelled", "returned"]);
const NOTIFICATION_STATUSES = Object.freeze(["sending", "sent", "failed", "logged", "skipped"]);
const SUPPORT_TOPICS = Object.freeze(["order", "product", "fit", "return", "payment", "account", "other"]);

/** FAQ groups, in the order the FAQ page shows them. */
const FAQ_CATEGORIES = Object.freeze([
  "Orders & delivery",
  "Fit & sizing",
  "Payments",
  "Returns & warranty",
  "Strap care",
  "Account",
]);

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
  "reviews",
  "newsletter",
  "trust",
]);

// Sections that list products and accept a `limit`.
const PRODUCT_SECTION_TYPES = Object.freeze(["best_sellers", "new_arrivals", "on_sale"]);

/**
 * The Watch Reborn home's sections (its own list in store settings, edited
 * on the same admin Homepage screen under "Watches").
 */
const REBORN_HOME_SECTION_TYPES = Object.freeze([
  "hero",
  "conditions",
  "brands",
  "highlights",
  "new_arrivals",
  "best_sellers",
  "vintage_picks",
]);

// Watch Reborn sections that list watches and accept a `limit`.
const REBORN_PRODUCT_SECTION_TYPES = Object.freeze(["new_arrivals", "best_sellers", "vintage_picks"]);

// Order updates go out on these channels (D43): WhatsApp for customers who
// asked, email to every customer with an email, SMS when a provider is set up.
const NOTIFICATION_CHANNELS = Object.freeze(["whatsapp", "email", "sms"]);

// How a parcel was booked: typed in by staff, or through Shiprocket.
const COURIER_PROVIDERS = Object.freeze(["manual", "shiprocket"]);

/**
 * Return requests (customer item 6):
 * - requested: sent by the customer, waiting for the team
 * - approved:  the team agreed; the customer sends the item back
 * - rejected:  refused, with the reason (closed)
 * - cancelled: withdrawn by the customer before a decision (closed)
 * - completed: the item came back, stock is in and the refund is done (closed)
 */
const RETURN_STATUSES = Object.freeze(["requested", "approved", "rejected", "cancelled", "completed"]);
const OPEN_RETURN_STATUSES = Object.freeze(["requested", "approved"]);
const RETURN_REASONS = Object.freeze(["damaged", "wrong_item", "not_as_described", "does_not_fit", "changed_mind", "other"]);
// A vintage piece comes back only when it is not what was promised.
const VINTAGE_RETURN_REASONS = Object.freeze(["damaged", "wrong_item", "not_as_described"]);

module.exports = {
  RETURN_STATUSES,
  OPEN_RETURN_STATUSES,
  RETURN_REASONS,
  VINTAGE_RETURN_REASONS,
  NOTIFICATION_CHANNELS,
  COURIER_PROVIDERS,
  HOMEPAGE_SECTION_TYPES,
  PRODUCT_SECTION_TYPES,
  REBORN_HOME_SECTION_TYPES,
  REBORN_PRODUCT_SECTION_TYPES,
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
  PROMOTION_TYPES,
  DISCOUNT_PROMOTION_TYPES,
  CMS_STATUSES,
  PAGE_PLACEMENTS,
  SUBSCRIBER_STATUSES,
  SUBSCRIBER_SOURCES,
  AUTH_TOKEN_PURPOSES,
  STOCK_ALERT_STATUSES,
  GALLERY_STATUSES,
  SUPPORT_STATUSES,
  ORDER_UPDATE_EVENTS,
  NOTIFICATION_STATUSES,
  SUPPORT_TOPICS,
  FAQ_CATEGORIES,
  REVIEW_STATUSES,
};
