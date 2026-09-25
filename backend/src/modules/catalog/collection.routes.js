const Collection = require("../../models/Collection");
const createReferenceCrud = require("./referenceCrud");
const { collectionRules } = require("./collection.validator");

// GET /api/collections?featured=&isActive=
// GET /api/collections/:id
// POST /api/collections                (admin)
// PUT /api/collections/:id             (admin, partial body)
// PATCH /api/collections/:id/status    (admin, { isActive })
const { router } = createReferenceCrud({
  Model: Collection,
  label: "Collection",
  rules: collectionRules,
  filters: { featured: "boolean" },
});

module.exports = router;
