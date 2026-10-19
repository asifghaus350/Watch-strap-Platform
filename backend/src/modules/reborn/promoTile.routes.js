const express = require("express");
const { body, query } = require("express-validator");

const PromoTile = require("../../models/PromoTile");
const AppError = require("../../errors/AppError");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { field, idParam, booleanField, statusRules, isUploadedImage } = require("../../utils/validators");
const { PROMO_TILE_PLACEMENTS, values } = require("../../constants/watches");
const { liveTiles } = require("./promoTile.service");

/**
 * Promotional tiles of Watch Reborn (M11 Part 2). Public: the live tiles of
 * one placement. Staff (catalogue area): every tile, add, edit, switch on
 * or off, delete.
 */
const PLACEMENTS = values(PROMO_TILE_PLACEMENTS);

const dateRule = (name) => body(name).optional({ values: "null" }).isISO8601().withMessage(`${name} must be a date`).toDate();

const tileRules = (partial) => [
  field("title", partial, "Title is required").isString().bail().trim().isLength({ min: 1, max: 80 }).withMessage("Title must be 1 to 80 characters"),
  body("text").optional().isString().bail().trim().isLength({ max: 200 }).withMessage("Text can be up to 200 characters"),
  body("image")
    .optional({ values: "null" })
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^https:\/\/\S+$/i.test(value) || isUploadedImage(value))
    .withMessage("Image must be an uploaded image or an https address"),
  field("link", partial, "Link is required")
    .isString()
    .bail()
    .trim()
    // Our own pages, or https: never javascript: or protocol-relative.
    .matches(/^(\/(?!\/)\S*|https:\/\/\S+)$/)
    .withMessage("Link must be an address on this site (starting with /) or https"),
  body("linkLabel").optional().isString().bail().trim().isLength({ min: 1, max: 30 }).withMessage("Button text must be 1 to 30 characters"),
  field("placement", partial, "Placement is required").isIn(PLACEMENTS).withMessage(`Placement must be one of: ${PLACEMENTS.join(", ")}`),
  body("position").optional().isInt({ min: 0, max: 48 }).withMessage("Position must be a whole number from 0 to 48").toInt(),
  body("tone").optional().isIn(["dark", "light"]).withMessage("Tone must be dark or light"),
  dateRule("startAt"),
  dateRule("endAt"),
  booleanField("isActive"),
];

const assertDates = ({ startAt, endAt }) => {
  if (startAt && endAt && new Date(endAt) <= new Date(startAt)) throw new AppError("The end must be after the start", 400);
};

const findTile = async (id) => {
  const tile = await PromoTile.findById(id);
  if (!tile) throw new AppError("Tile not found", 404);
  return tile;
};

const router = express.Router();

// GET /api/promo-tiles?placement=reborn-new — public: the live tiles
router.get(
  "/",
  validate([query("placement").isIn(PLACEMENTS).withMessage(`placement must be one of: ${PLACEMENTS.join(", ")}`)]),
  async (req, res) => {
    sendSuccess(res, { message: "Tiles", data: await liveTiles(req.query.placement) });
  }
);

router.use("/admin", staffOnly("catalog"));

// GET /api/promo-tiles/admin?placement= — every tile, live or not
router.get(
  "/admin",
  validate([query("placement").optional().isIn(PLACEMENTS).withMessage(`placement must be one of: ${PLACEMENTS.join(", ")}`)]),
  async (req, res) => {
    const filter = req.query.placement ? { placement: req.query.placement } : {};
    const data = await PromoTile.find(filter).sort({ placement: 1, position: 1, createdAt: 1 }).lean();
    sendSuccess(res, { message: "Tiles", data });
  }
);

// POST /api/promo-tiles/admin
router.post("/admin", validate(tileRules(false)), async (req, res) => {
  assertDates(req.body);
  const data = await PromoTile.create(req.body);
  sendSuccess(res, { status: 201, message: `Tile ${data.title} added`, data });
});

// PUT /api/promo-tiles/admin/:id — partial
router.put("/admin/:id", validate([idParam(), ...tileRules(true)]), async (req, res) => {
  const tile = await findTile(req.params.id);
  Object.assign(tile, req.body);
  assertDates(tile);
  await tile.save();
  sendSuccess(res, { message: `Tile ${tile.title} saved`, data: tile });
});

// PATCH /api/promo-tiles/admin/:id/status — { isActive }
router.patch("/admin/:id/status", validate(statusRules), async (req, res) => {
  const tile = await findTile(req.params.id);
  tile.isActive = req.body.isActive;
  await tile.save();
  sendSuccess(res, { message: `Tile ${tile.title} ${tile.isActive ? "switched on" : "switched off"}`, data: tile });
});

// DELETE /api/promo-tiles/admin/:id
router.delete("/admin/:id", validate([idParam()]), async (req, res) => {
  const tile = await findTile(req.params.id);
  await tile.deleteOne();
  sendSuccess(res, { message: `Tile ${tile.title} deleted`, data: { _id: tile._id } });
});

module.exports = router;
