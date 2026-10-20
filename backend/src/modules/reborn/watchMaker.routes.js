const WatchMaker = require("../../models/WatchMaker");
const createReferenceCrud = require("../catalog/referenceCrud");
const { requiredString, optionalString, slugField, booleanField, sortOrderField } = require("../../utils/validators");

/** @param {boolean} partial true for update */
const watchMakerRules = (partial) => [
  requiredString("name", partial, "Brand name"),
  slugField(partial, "Brand address (slug)"),
  optionalString("description", "Description"),
  optionalString("logo", "Logo"),
  optionalString("banner", "Banner"),
  optionalString("tileImage", "Tile photo"),
  optionalString("countryOfOrigin", "Country of origin"),
  booleanField("isAuthorised"),
  sortOrderField(),
  booleanField("isActive"),
];

// Watch Reborn brands (M11), managed like the other catalogue lists:
// GET /api/watch-makers?isAuthorised=&isActive=, GET /:id, and for staff
// POST /, PUT /:id, PATCH /:id/status.
const { router } = createReferenceCrud({
  Model: WatchMaker,
  label: "Watch brand",
  rules: watchMakerRules,
  filters: { isAuthorised: "boolean" },
});

module.exports = router;
