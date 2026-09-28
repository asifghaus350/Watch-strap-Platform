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

const DEFAULT_COMPATIBILITY_MODE = Object.freeze({
  smart: "explicit",
  traditional: "lugWidth",
});

module.exports = {
  USER_ROLES,
  CATEGORY_TYPES,
  LUG_WIDTH_UNITS,
  WATCH_BRAND_TYPES,
  COMPATIBILITY_MODES,
  DEFAULT_COMPATIBILITY_MODE,
};
