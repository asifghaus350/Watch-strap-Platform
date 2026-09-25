const Material = require("../../models/Material");
const createReferenceCrud = require("./referenceCrud");
const { materialRules } = require("./material.validator");

// GET /api/materials?isActive=
// GET /api/materials/:id
// POST /api/materials                  (admin)
// PUT /api/materials/:id               (admin, partial body)
// PATCH /api/materials/:id/status      (admin, { isActive })
const { router } = createReferenceCrud({
  Model: Material,
  label: "Material",
  rules: materialRules,
});

module.exports = router;
