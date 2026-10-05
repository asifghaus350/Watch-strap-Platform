const express = require("express");
const { query } = require("express-validator");

const dashboardService = require("./dashboard.service");
const reportService = require("./report.service");
const activityService = require("../activity/activity.service");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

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

const readRange = (req) => ({
  from: typeof req.query.from === "string" ? req.query.from : undefined,
  to: typeof req.query.to === "string" ? req.query.to : undefined,
});

const router = express.Router();

router.use(adminOnly);

// GET /api/admin/dashboard — today, last 7/30 days, daily revenue, top
// products, low stock, orders needing action, recent orders
router.get("/dashboard", async (req, res) => {
  const data = await dashboardService.getDashboard();
  sendSuccess(res, { message: "Dashboard retrieved", data });
});

// GET /api/admin/reports/sales?from=2026-09-01&to=2026-09-30&format=json|csv
// Dates are Indian calendar days, both included (default: last 30 days).
router.get("/reports/sales", validate(reportRules), async (req, res) => {
  if (req.query.format === "csv") {
    const { filename, body } = await reportService.getSalesCsv(readRange(req));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(body);
  }

  const data = await reportService.getSalesReport(readRange(req));
  return sendSuccess(res, { message: "Sales report retrieved", data });
});

// GET /api/admin/activity?actorId=&entityType=&entityId=&search=&from=&to=&page=&limit=
// What admins changed, newest first (20 per page, up to 100).
router.get("/activity", validate(activityRules), async (req, res) => {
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
