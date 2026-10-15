/**
 * Staff roles (D45). "admin" is the owner and may do everything; the other
 * staff roles get the areas listed for them. Customers are not staff.
 *
 * Admin only (not listed here): settings, coupons, promotions, content,
 * newsletter, sales reports, the activity log, the customers, newsletter and
 * promotion CSVs, and creating staff or changing anyone's role.
 */
const STAFF_ROLES = Object.freeze(["admin", "operations", "support"]);

const ACCESS = Object.freeze({
  // The dashboard's counts and recent orders.
  dashboard: ["operations", "support"],
  // Every order: read, cancel, resend a WhatsApp update.
  orders: ["operations", "support"],
  // Move an order along: confirm, pack, ship, deliver, mark returned.
  fulfilment: ["operations"],
  // Products, variants, reference lists, watches, compatibility, sets and product photos.
  catalog: ["operations"],
  // Stock levels, adjustments, the ledger and the inventory CSV.
  inventory: ["operations"],
  // The customers list and a customer's page (read only).
  customers: ["support"],
  // Review moderation.
  reviews: ["support"],
  // The support inbox and customer gallery moderation.
  community: ["support"],
});

const AREAS = Object.freeze(Object.keys(ACCESS));

const isStaff = (user) => STAFF_ROLES.includes(user?.role);

/** May this user (req.user, or a user document) work in this area? */
const can = (user, area) => user?.role === "admin" || (ACCESS[area] ?? []).includes(user?.role);

/** The roles allowed in an area, admin first (for authorize()). */
const rolesFor = (area) => ["admin", ...(ACCESS[area] ?? [])];

module.exports = { STAFF_ROLES, ACCESS, AREAS, isStaff, can, rolesFor };
