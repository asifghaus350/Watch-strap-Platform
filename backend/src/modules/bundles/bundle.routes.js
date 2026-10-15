const express = require("express");

const bundleService = require("./bundle.service");
const rules = require("./bundle.validator");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

// GET /api/bundles?productId= — public: live sets (or the sets with this strap)
router.get("/", validate(rules.listRules), async (req, res) => {
  const data = await bundleService.listLiveBundles({ productId: req.query.productId || undefined });
  sendSuccess(res, { message: "Sets retrieved", data });
});

// GET /api/bundles/slug/:slug — public: one live set with each strap's sizes and colours
router.get("/slug/:slug", validate(rules.slugRules), async (req, res) => {
  const data = await bundleService.getBundleBySlug(req.params.slug);
  sendSuccess(res, { message: "Set retrieved", data });
});

// Everything below is set management for admins.
router.use(staffOnly("catalog"));

// GET /api/bundles/all?search=&state=live|scheduled|ended|off&page=&limit=
router.get("/all", validate(rules.adminListRules), async (req, res) => {
  const { items, meta } = await bundleService.listBundles({
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : undefined,
    state: req.query.state || undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendSuccess(res, { message: "Sets retrieved", data: items, meta });
});

// POST /api/bundles
router.post("/", validate(rules.createBundleRules), async (req, res) => {
  const data = await bundleService.createBundle(req.body, req.user.userId);
  sendSuccess(res, { status: 201, message: `Set ${data.name} created`, data });
});

// GET /api/bundles/:id
router.get("/:id", validate(rules.idRules), async (req, res) => {
  sendSuccess(res, { message: "Set retrieved", data: await bundleService.getBundle(req.params.id) });
});

// PUT /api/bundles/:id — partial
router.put("/:id", validate(rules.updateBundleRules), async (req, res) => {
  const data = await bundleService.updateBundle(req.params.id, req.body);
  sendSuccess(res, { message: `Set ${data.name} saved`, data });
});

// PATCH /api/bundles/:id/status — { isActive }
router.patch("/:id/status", validate(rules.statusRules), async (req, res) => {
  const data = await bundleService.setBundleStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: `Set ${data.name} ${data.isActive ? "turned on" : "turned off"}`, data });
});

// DELETE /api/bundles/:id
router.delete("/:id", validate(rules.idRules), async (req, res) => {
  const data = await bundleService.deleteBundle(req.params.id);
  sendSuccess(res, { message: `Set ${data.name} deleted`, data });
});

module.exports = router;
