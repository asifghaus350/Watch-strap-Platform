const express = require("express");
const { body, query } = require("express-validator");

const myWatches = require("./myWatches.service");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, SLUG_PATTERN } = require("../../utils/validators");

const nicknameRule = () =>
  body("nickname").optional().isString().withMessage("Nickname must be text").bail().trim().isLength({ max: 60 }).withMessage("Keep the nickname under 60 characters");

const slugRule = (name) => body(name).optional({ values: "falsy" }).isString().bail().matches(SLUG_PATTERN).withMessage(`Invalid ${name}`);

const addRules = [
  nicknameRule(),
  slugRule("brand"),
  slugRule("series"),
  slugRule("model"),
  body("size").optional({ values: "falsy" }).isString().isLength({ max: 30 }).withMessage("Invalid size"),
  body("lugWidth")
    .optional({ values: "falsy" })
    .matches(/^\d+(\.\d+)?\s?(mm)?$/i)
    .withMessage("lugWidth must look like 20 or 20mm"),
  body("series").custom((value, { req }) => !value || req.body.brand).withMessage("Choose the brand first"),
  body("model").custom((value, { req }) => !value || req.body.series).withMessage("Choose the series first"),
  body("size").custom((value, { req }) => !value || req.body.model).withMessage("Choose the model first"),
];

const router = express.Router();
router.use(authenticate);

// GET /api/my-watches — the customer's saved watches with their Find My Strap query
router.get("/", async (req, res) => {
  sendSuccess(res, { message: "My watches", data: await myWatches.listWatches(req.user.userId) });
});

// GET /api/my-watches/fits?variantId= — does this strap fit each saved watch?
router.get("/fits", validate([query("variantId").isMongoId().withMessage("Invalid variantId")]), async (req, res) => {
  sendSuccess(res, { message: "Fit for my watches", data: await myWatches.fitsForVariant(req.user.userId, req.query.variantId) });
});

// POST /api/my-watches — { nickname?, brand?, series?, model?, size?, lugWidth? } (a brand or a lug width)
router.post("/", validate(addRules), async (req, res) => {
  const data = await myWatches.addWatch(req.user.userId, req.body);
  sendSuccess(res, { status: 201, message: "Watch saved", data });
});

// PATCH /api/my-watches/:id — { nickname }
router.patch("/:id", validate([idParam(), nicknameRule()]), async (req, res) => {
  sendSuccess(res, { message: "Watch renamed", data: await myWatches.renameWatch(req.user.userId, req.params.id, { nickname: req.body.nickname ?? "" }) });
});

// DELETE /api/my-watches/:id
router.delete("/:id", validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Watch removed", data: await myWatches.removeWatch(req.user.userId, req.params.id) });
});

module.exports = router;
