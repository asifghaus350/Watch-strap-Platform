/**
 * Shared enum values. Models, validators and services import from here
 * so the allowed values are defined in exactly one place.
 */
const USER_ROLES = Object.freeze(["customer", "admin"]);

const CATEGORY_TYPES = Object.freeze([
  "strapType",
  "material",
  "device",
  "collection",
  "sale",
]);

const LUG_WIDTH_UNITS = Object.freeze(["mm"]);

module.exports = {
  USER_ROLES,
  CATEGORY_TYPES,
  LUG_WIDTH_UNITS,
};
