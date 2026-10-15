const express = require("express");
const { query } = require("express-validator");

const dashboardService = require("./dashboard.service");
const reportService = require("./report.service");
const exportService = require("./export.service");
const activityService = require("../activity/activity.service");
const validate = require("../../middleware/validate");
const { allow, authenticate, authorize } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { USER_ROLES, SUBSCRIBER_STATUSES } = require("../../constants/enums");

const dayQuery = (name) =>
  query(name)
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${name} must be a date like 2026-09-30`);

const reportRules = [
  dayQuery("from"),
  dayQuery("to"),
  query("format").optional().isIn(["json", "csv"]).withMessage("format must be json or csv"),
];

const activityRules = [
  dayQuery("from"),
  dayQuery("to"),
  query("actorId").optional().isMongoId().withMessage("Invalid actorId"),
  query("entityId").optional().isMongoId().withMessage("Invalid entityId"),
  query("entityType")
    .optional()
    .isIn(activityService.ENTITY_TYPES)
    .withMessage(`entityType must be one of: ${activityService.ENTITY_TYPES.join(", ")}`),
  query("search").optional().isString().isLength({ max: 100 }).withMessage("search can be up to 100 characters"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be 1 or more"),
  query("limit").optional().isInt({ min: 1, max: 100 }).withMessage("limit must be 1–100"),
];

const trueFalse = (name) => query(name).optional().isIn(["true", "false"]).withMessage(`${name} must be true or false`);
const searchQuery = query("search").optional().isString().isLength({ max: 100 }).withMessage("search can be up to 100 characters");

const exportRules = {
  customers: [searchQuery, trueFalse("isActive"), query("role").optional().isIn([...USER_ROLES, "guest", "staff"]).withMessage("Unknown role")],
  inventory: [searchQuery, trueFalse("lowStock"), trueFalse("outOfStock")],
  subscribers: [query("status").optional().isIn(SUBSCRIBER_STATUSES).withMessage("Unknown status")],
  promotionUsage: [dayQuery("from"), dayQuery("to"), query("promotionId").optional().isMongoId().withMessage("Invalid promotionId")],
};

const text = (req, name) => (typeof req.query[name] === "string" && req.query[name].trim() ? req.query[name].trim() : undefined);
const flag = (req, name) => (req.query[name] === undefined ? undefined : req.query[name] === "true");

/** Sends a CSV file as a download and notes it in the activity log. */
const sendCsv = (req, res, { filename, body, count }, { name, label }) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-Row-Count", String(count));
  res.status(200).send(body);
  activityService.recordExport(req.user.userId, { name, label, count, filters: { ...req.query } });
};

const readRange = (req) => ({
  from: typeof req.query.from === "string" ? req.query.from : undefined,
  to: typeof req.query.to === "string" ? req.query.to : undefined,
});

const router = express.Router();

// Each route says which staff may use it (D45); unlisted means admin only.
router.use(authenticate);

// GET /api/admin/dashboard — today, last 7/30 days, daily revenue, top
// products, low stock, orders needing action, recent orders
router.get("/dashboard", allow("dashboard"), async (req, res) => {
  const data = await dashboardService.getDashboard();
  sendSuccess(res, { message: "Dashboard retrieved", data });
});

// GET /api/admin/reports/sales?from=2026-09-01&to=2026-09-30&format=json|csv
// Dates are Indian calendar days, both included (default: last 30 days).
router.get("/reports/sales", authorize("admin"), validate(reportRules), async (req, res) => {
  if (req.query.format === "csv") {
    return sendCsv(req, res, await reportService.getSalesCsv(readRange(req)), { name: "sales", label: "the sales CSV" });
  }

  const data = await reportService.getSalesReport(readRange(req));
  return sendSuccess(res, { message: "Sales report retrieved", data });
});

// CSV downloads. Each takes the same filters as its admin screen.
// GET /api/admin/exports/customers?search=&role=&isActive=
router.get("/exports/customers", authorize("admin"), validate(exportRules.customers), async (req, res) =>
  sendCsv(
    req,
    res,
    await exportService.customersCsv({ search: text(req, "search"), role: text(req, "role"), isActive: flag(req, "isActive") }),
    { name: "customers", label: "the customers CSV" }
  )
);

// GET /api/admin/exports/inventory?search=&lowStock=&outOfStock=
router.get("/exports/inventory", allow("inventory"), validate(exportRules.inventory), async (req, res) =>
  sendCsv(
    req,
    res,
    await exportService.inventoryCsv({ search: text(req, "search"), lowStock: flag(req, "lowStock") === true, outOfStock: flag(req, "outOfStock") === true }),
    { name: "inventory", label: "the inventory CSV" }
  )
);

// GET /api/admin/exports/subscribers?status=
router.get("/exports/subscribers", authorize("admin"), validate(exportRules.subscribers), async (req, res) =>
  sendCsv(req, res, await exportService.subscribersCsv({ status: text(req, "status") }), { name: "subscribers", label: "the newsletter CSV" })
);

// GET /api/admin/exports/promotion-usage?from=&to=&promotionId= (Indian days, default last 30)
router.get("/exports/promotion-usage", authorize("admin"), validate(exportRules.promotionUsage), async (req, res) =>
  sendCsv(req, res, await exportService.promotionUsageCsv({ ...readRange(req), promotionId: text(req, "promotionId") }), {
    name: "promotion_usage",
    label: "the promotion usage CSV",
  })
);

// GET /api/admin/activity?actorId=&entityType=&entityId=&search=&from=&to=&page=&limit=
// What admins changed, newest first (20 per page, up to 100).
router.get("/activity", authorize("admin"), validate(activityRules), async (req, res) => {
  const text = (name) => (typeof req.query[name] === "string" && req.query[name].trim() ? req.query[name].trim() : undefined);
  const { items, meta } = await activityService.listActivity({
    ...readRange(req),
    actorId: text("actorId"),
    entityType: text("entityType"),
    entityId: text("entityId"),
    search: text("search"),
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendSuccess(res, { message: "Activity retrieved", data: items, meta: { ...meta, entityTypes: activityService.ENTITY_TYPES } });
});

module.exports = router;
