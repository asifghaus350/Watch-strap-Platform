const express = require("express");
const { body, param, query } = require("express-validator");

const inventoryService = require("./inventory.service");
const bulkUpdate = require("./bulkUpdate.service");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const pageRules = [
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
];

const listRules = [
  query("lowStock").optional().isIn(["true", "false"]).withMessage("lowStock must be true or false"),
  query("outOfStock").optional().isIn(["true", "false"]).withMessage("outOfStock must be true or false"),
  query("search").optional().isString().isLength({ max: 100 }),
  ...pageRules,
];

const adjustRules = [
  body("variantId").isMongoId().withMessage("variantId must be a valid id"),
  body("change")
    .exists()
    .withMessage("change is required")
    .bail()
    .isInt({ min: -10000, max: 10000 })
    .withMessage("change must be a whole number")
    .bail()
    .toInt()
    .custom((value) => value !== 0)
    .withMessage("change cannot be zero"),
  body("type")
    .optional()
    .isIn(["adjustment", "restock"])
    .withMessage("type must be adjustment or restock"),
  body("reason")
    .exists({ values: "falsy" })
    .withMessage("A reason is required for every stock change")
    .bail()
    .isString()
    .trim()
    .isLength({ min: 3, max: 300 })
    .withMessage("reason must be 3–300 characters"),
];

const historyRules = [param("variantId").isMongoId().withMessage("Invalid variantId"), ...pageRules];

const router = express.Router();

router.use(staffOnly("inventory"));

// GET /api/inventory?lowStock=true&outOfStock=true&search=&page=&limit=
router.get("/", validate(listRules), async (req, res) => {
  const { items, meta } = await inventoryService.listInventory({
    lowStock: req.query.lowStock === "true",
    outOfStock: req.query.outOfStock === "true",
    search: typeof req.query.search === "string" && req.query.search.trim() ? req.query.search : undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 10,
  });
  sendSuccess(res, { message: "Inventory retrieved", data: items, meta });
});

// POST /api/inventory/adjust — { variantId, change (signed), type?, reason }
router.post("/adjust", validate(adjustRules), async (req, res) => {
  const data = await inventoryService.adjustStock({ ...req.body, performedBy: req.user.userId });
  sendSuccess(res, { status: 201, message: "Stock updated", data });
});

const csvRules = [
  body("csv")
    .isString()
    .withMessage("Choose a CSV file")
    .bail()
    .isLength({ min: 1, max: 900000 })
    .withMessage("The file is empty or too big (split it)"),
];

// POST /api/inventory/bulk-update/preview — { csv }: what the file would change (nothing saved)
router.post("/bulk-update/preview", validate(csvRules), async (req, res) => {
  sendSuccess(res, { message: "Preview ready", data: await bulkUpdate.preview(req.body.csv) });
});

// POST /api/inventory/bulk-update — { csv }: saves the changes; refused while any row has a problem
router.post("/bulk-update", validate(csvRules), async (req, res) => {
  const data = await bulkUpdate.apply(req.body.csv, { performedBy: req.user.userId });
  sendSuccess(res, { message: `${data.updated} variant(s) updated`, data });
});

// GET /api/inventory/:variantId/history — ledger, newest first
router.get("/:variantId/history", validate(historyRules), async (req, res) => {
  const { items, meta } = await inventoryService.getHistory(req.params.variantId, {
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendSuccess(res, { message: "Stock history retrieved", data: items, meta });
});

module.exports = router;
