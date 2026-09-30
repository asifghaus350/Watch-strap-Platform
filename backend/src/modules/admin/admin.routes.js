const express = require("express");
const { query } = require("express-validator");

const dashboardService = require("./dashboard.service");
const reportService = require("./report.service");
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

module.exports = router;
