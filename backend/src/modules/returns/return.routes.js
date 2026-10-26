const express = require("express");
const { body, param, query } = require("express-validator");

const returnService = require("./return.service");
const validate = require("../../middleware/validate");
const { authenticate, allow } = require("../../middleware/auth");
const { formLimiter } = require("../../middleware/rateLimit");
const { sendSuccess } = require("../../utils/response");
const { idParam, isUploadedImage } = require("../../utils/validators");
const { RETURN_REASONS, RETURN_STATUSES } = require("../../constants/enums");
const { maxReviewImages } = require("../../config/commerce");

/** Customer side: POST /api/orders/:id/returns and its cancel live on the order routes (guest links open them). */
const requestRules = [
  idParam(),
  body("items").isArray({ min: 1, max: 50 }).withMessage("Choose at least one item to return"),
  body("items.*.index").isInt({ min: 0, max: 100 }).withMessage("Invalid item").toInt(),
  body("items.*.quantity").isInt({ min: 1, max: 100 }).withMessage("Quantity must be at least 1").toInt(),
  body("reason").isIn(RETURN_REASONS).withMessage("Choose why you are returning it"),
  body("details")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Details must be text")
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Details can be up to 1000 characters"),
  body("images").optional().isArray({ max: maxReviewImages }).withMessage(`Add up to ${maxReviewImages} photos`),
  body("images.*").isString().bail().custom(isUploadedImage).withMessage("Photos must be uploaded through the store"),
];

const cancelRules = [idParam(), param("returnId").isMongoId().withMessage("Invalid return request")];

const messageRule = (required) =>
  (required ? body("message") : body("message").optional({ values: "falsy" }))
    .isString()
    .withMessage("Write a message")
    .bail()
    .trim()
    .isLength({ min: required ? 5 : 0, max: 1000 })
    .withMessage(required ? "Tell the customer why, in 5 to 1000 characters" : "The message can be up to 1000 characters");

const listRules = [
  query("status").optional({ values: "falsy" }).isIn(RETURN_STATUSES).withMessage("Unknown status"),
  query("search").optional().isString().isLength({ max: 100 }),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer").toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50").toInt(),
];

const completeRules = [
  idParam(),
  // Paise; left out, the suggested share is refunded.
  body("refundAmount").optional({ values: "null" }).isInt({ min: 0, max: 100000000 }).withMessage("The refund must be a whole number of paise").toInt(),
  body("note")
    .optional({ values: "falsy" })
    .isString()
    .bail()
    .trim()
    .isLength({ max: 300 })
    .withMessage("The note can be up to 300 characters"),
];

const sendPdf = (res, note, pdf) => {
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${note.number.replace(/\//g, "-")}.pdf"`,
    "Cache-Control": "private, no-store",
  });
  res.send(pdf);
};

/** Mounted on the order routes, after authenticate. */
const customerRoutes = (router) => {
  // POST /api/orders/:id/returns — { items: [{ index, quantity }], reason, details?, images? }
  router.post("/:id/returns", formLimiter, validate(requestRules), async (req, res) => {
    const data = await returnService.requestReturn(req.params.id, req.body, req.user);
    sendSuccess(res, { status: 201, message: `Return request ${data.returnNumber} sent`, data });
  });

  // GET /api/orders/:id/returns/:returnId/credit-note — the return's GST credit note PDF (E51)
  router.get("/:id/returns/:returnId/credit-note", validate(cancelRules), async (req, res) => {
    const { note, pdf } = await returnService.creditNotePdf(req.params.returnId, { orderId: req.params.id, userId: req.user.userId });
    sendPdf(res, note, pdf);
  });

  // PATCH /api/orders/:id/returns/:returnId/cancel — withdraw a request the team has not answered
  router.patch("/:id/returns/:returnId/cancel", validate(cancelRules), async (req, res) => {
    const data = await returnService.cancelReturn(req.params.id, req.params.returnId, req.user);
    sendSuccess(res, { message: `Return request ${data.returnNumber} withdrawn`, data });
  });
};

const router = express.Router();
router.use(authenticate);

// GET /api/returns — staff: every request (?status=&search=&page=&limit=), meta.statusCounts
router.get("/", allow("orders"), validate(listRules), async (req, res) => {
  const { status, search, page, limit } = { ...req.query };
  const { items, meta } = await returnService.listReturns({ status: status || undefined, search: search?.trim() || undefined, page: page || 1, limit: limit || 20 });
  sendSuccess(res, { message: "Return requests retrieved", data: items, meta });
});

// GET /api/returns/:id — staff: one request, its order and what completing it would refund
router.get("/:id", allow("orders"), validate([idParam()]), async (req, res) => {
  const data = await returnService.getReturn(req.params.id);
  sendSuccess(res, { message: "Return request retrieved", data });
});

// GET /api/returns/:id/credit-note — staff: the return's GST credit note PDF (E51)
router.get("/:id/credit-note", allow("orders"), validate([idParam()]), async (req, res) => {
  const { note, pdf } = await returnService.creditNotePdf(req.params.id);
  sendPdf(res, note, pdf);
});

// PATCH /api/returns/:id/approve — { message? }: how to send it back
router.patch("/:id/approve", allow("orders"), validate([idParam(), messageRule(false)]), async (req, res) => {
  const data = await returnService.approveReturn(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Return ${data.returnNumber} approved`, data });
});

// PATCH /api/returns/:id/reject — { message }: why not
router.patch("/:id/reject", allow("orders"), validate([idParam(), messageRule(true)]), async (req, res) => {
  const data = await returnService.rejectReturn(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Return ${data.returnNumber} rejected`, data });
});

// PATCH /api/returns/:id/complete — { refundAmount?, note? }: the parcel is back; stock in, refund out
router.patch("/:id/complete", allow("fulfilment"), validate(completeRules), async (req, res) => {
  const data = await returnService.completeReturn(req.params.id, req.body, req.user);
  sendSuccess(res, { message: `Return ${data.returnNumber} completed`, data });
});

module.exports = { router, customerRoutes };
