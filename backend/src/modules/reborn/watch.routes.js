const express = require("express");

const watchService = require("./watch.service");
const listingService = require("./listing.service");
const { watchRules, watchVariantRules, listWatchRules } = require("./watch.validator");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, statusRules, SLUG_PATTERN } = require("../../utils/validators");
const { param, query } = require("express-validator");

const router = express.Router();

// ---- Storefront (M11 Part 2): public ----

const slugParam = (name) => param(name).isString().trim().toLowerCase().matches(SLUG_PATTERN).withMessage("Invalid address");

const listRules = [
  ...listingService.FILTER_KEYS.map((key) =>
    query(key).optional().isString().withMessage(`${key} must be text`).bail().isLength({ max: 400 }).withMessage(`${key} is too long`)
  ),
  query("search").optional().isString().isLength({ max: 80 }).withMessage("search can be up to 80 characters"),
  query("inStock").optional().isIn(["true", "false"]).withMessage("inStock must be true or false"),
  query("sort").optional().isIn(listingService.SORTS).withMessage(`sort must be one of: ${listingService.SORTS.join(", ")}`),
  query("page").optional().isInt({ min: 1, max: 1000 }).withMessage("page must be a positive whole number").toInt(),
  query("limit").optional().isInt({ min: 1, max: 48 }).withMessage("limit must be between 1 and 48").toInt(),
];

/** "titan,casio" -> ["titan", "casio"]; filters are lists of values. */
const readFilters = (reqQuery) =>
  Object.fromEntries(
    listingService.FILTER_KEYS.filter((key) => typeof reqQuery[key] === "string" && reqQuery[key].trim()).map((key) => [
      key,
      [...new Set(reqQuery[key].split(",").map((value) => value.trim().toLowerCase()).filter(Boolean))].slice(0, 20),
    ])
  );

// GET /api/reborn/watches?condition=new&brand=titan,casio&price=2000-5000&dialColour=blue&sort=&page=&limit=
// Every filter takes a comma list; meta.facets gives each filter's options with counts.
router.get("/watches", validate(listRules), async (req, res) => {
  const reqQuery = { ...req.query };
  const { items, meta } = await listingService.listWatches({
    filters: readFilters(reqQuery),
    search: typeof reqQuery.search === "string" && reqQuery.search.trim() ? reqQuery.search.trim() : undefined,
    inStock: reqQuery.inStock === "true",
    sort: reqQuery.sort || "featured",
    page: reqQuery.page || 1,
    limit: reqQuery.limit || 24,
  });
  sendSuccess(res, { message: "Watches", data: items, meta });
});

// GET /api/reborn/watches/:slug — one watch with its dial colours
router.get("/watches/:slug", validate([slugParam("slug")]), async (req, res) => {
  sendSuccess(res, { message: "Watch", data: await listingService.getWatchBySlug(req.params.slug) });
});

// GET /api/reborn/home — brands, new arrivals, best sellers, vintage picks, tiles
router.get("/home", async (req, res) => {
  sendSuccess(res, { message: "Watch Reborn", data: await listingService.getHome() });
});

// GET /api/reborn/brands — brands with watches on sale, and how many
router.get("/brands", async (req, res) => {
  sendSuccess(res, { message: "Watch brands", data: await listingService.listBrands() });
});

// GET /api/reborn/brands/:slug
router.get("/brands/:slug", validate([slugParam("slug")]), async (req, res) => {
  sendSuccess(res, { message: "Watch brand", data: await listingService.getBrand(req.params.slug) });
});

// ---- Back office (M11 Part 1): the catalogue area (admin and operations) ----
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
