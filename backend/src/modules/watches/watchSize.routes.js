const express = require("express");

const { crud } = require("./watchSize.service");

// Sizes are created and listed under their model:
// POST / GET /api/watch-models/:id/sizes
const router = express.Router();

// GET /:id · PUT /:id (admin, partial; modelId moves it) · PATCH /:id/status (admin)
crud.mount(router);

module.exports = router;
