const Color = require("../../models/Color");
const createReferenceCrud = require("./referenceCrud");
const { colorRules } = require("./color.validator");

// GET /api/colors?isActive=
// GET /api/colors/:id
// POST /api/colors                     (admin)
// PUT /api/colors/:id                  (admin, partial body)
// PATCH /api/colors/:id/status         (admin, { isActive })
const { router } = createReferenceCrud({
  Model: Color,
  label: "Color",
  rules: colorRules,
});

module.exports = router;
