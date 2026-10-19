const express = require("express");

const watchService = require("./watch.service");
const { watchRules, watchVariantRules, listWatchRules } = require("./watch.validator");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, statusRules } = require("../../utils/validators");

const router = express.Router();

// Watch Reborn back office (M11): the catalogue area (admin and operations).
// The storefront's routes come with Part 2.
router.use("/admin", staffOnly("catalog"));

// GET /api/reborn/admin/watches?condition=&makerId=&search=&isActive=&page=&limit=
router.get("/admin/watches", validate(listWatchRules), async (req, res) => {
  const { items, meta } = await watchService.listWatches({
    condition: req.query.condition,
    makerId: req.query.makerId,
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
    isActive: req.query.isActive === undefined ? undefined : req.query.isActive === "true",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });
  sendSuccess(res, { message: "Watches", data: items, meta });
});

// POST /api/reborn/admin/watches — a new or vintage watch (no variants yet)
router.post("/admin/watches", validate(watchRules(false)), async (req, res) => {
  const data = await watchService.createWatch(req.body);
  sendSuccess(res, { status: 201, message: `${data.name} added`, data });
});

// GET /api/reborn/admin/watches/:id — with every variant
router.get("/admin/watches/:id", validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Watch", data: await watchService.getWatch(req.params.id) });
});

// PUT /api/reborn/admin/watches/:id — partial
router.put("/admin/watches/:id", validate([idParam(), ...watchRules(true)]), async (req, res) => {
  const data = await watchService.updateWatch(req.params.id, req.body);
  sendSuccess(res, { message: `${data.name} saved`, data });
});

// PATCH /api/reborn/admin/watches/:id/status — { isActive }
router.patch("/admin/watches/:id/status", validate(statusRules), async (req, res) => {
  const data = await watchService.setWatchStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: `${data.name} ${data.isActive ? "is on sale" : "is hidden"}`, data });
});

// POST /api/reborn/admin/watches/:id/variants — { sku, dialColour, price, compareAtPrice?, stock?, images? }
router.post("/admin/watches/:id/variants", validate([idParam(), ...watchVariantRules(false)]), async (req, res) => {
  const data = await watchService.addVariant(req.params.id, req.body, { performedBy: req.user.userId });
  sendSuccess(res, { status: 201, message: "Variant added", data });
});

// PUT /api/reborn/admin/variants/:id — partial; a new stock figure goes through the ledger
router.put("/admin/variants/:id", validate([idParam(), ...watchVariantRules(true)]), async (req, res) => {
  const data = await watchService.updateVariant(req.params.id, req.body, { performedBy: req.user.userId });
  sendSuccess(res, { message: "Variant saved", data });
});

// PATCH /api/reborn/admin/variants/:id/status — { isActive }
router.patch("/admin/variants/:id/status", validate(statusRules), async (req, res) => {
  const data = await watchService.setVariantStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: "Variant updated", data });
});

module.exports = router;
