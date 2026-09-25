const Category = require("../../models/Category");
const createReferenceCrud = require("./referenceCrud");
const { categoryRules } = require("./category.validator");

// GET /api/categories?type=&isActive=
// GET /api/categories/:id
// POST /api/categories                 (admin)
// PUT /api/categories/:id              (admin, partial body)
// PATCH /api/categories/:id/status     (admin, { isActive })
const { router } = createReferenceCrud({
  Model: Category,
  label: "Category",
  rules: categoryRules,
  filters: { type: "string" },
});

module.exports = router;
