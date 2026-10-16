const express = require("express");
const { body } = require("express-validator");

const campaignService = require("./campaign.service");
const validate = require("../../middleware/validate");
const { adminOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam } = require("../../utils/validators");

const newsletterRules = (partial) => [
  (partial ? body("subject").optional() : body("subject").exists({ values: "falsy" }).withMessage("Add a subject").bail())
    .isString()
    .trim()
    .isLength({ min: 3, max: 120 })
    .withMessage("Keep the subject between 3 and 120 characters"),
  (partial ? body("body").optional() : body("body").exists({ values: "falsy" }).withMessage("Write the newsletter").bail())
    .isString()
    .isLength({ min: 10, max: 20000 })
    .withMessage("Write between 10 and 20,000 characters"),
];

const router = express.Router();

// Newsletters to the subscribers (admin only).
router.use(adminOnly);

// GET /api/newsletters — newest first, with meta.subscribers (how many would get it)
router.get("/", async (req, res) => {
  const { items, meta } = await campaignService.listNewsletters();
  sendSuccess(res, { message: "Newsletters", data: items, meta });
});

// POST /api/newsletters — { subject, body }: a draft
router.post("/", validate(newsletterRules(false)), async (req, res) => {
  const data = await campaignService.createNewsletter(req.body, req.user.userId);
  sendSuccess(res, { status: 201, message: "Draft saved", data });
});

// GET /api/newsletters/:id
router.get("/:id", validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Newsletter", data: await campaignService.getNewsletter(req.params.id) });
});

// PUT /api/newsletters/:id — { subject?, body? }: drafts only
router.put("/:id", validate([idParam(), ...newsletterRules(true)]), async (req, res) => {
  sendSuccess(res, { message: "Draft saved", data: await campaignService.updateNewsletter(req.params.id, req.body) });
});

// DELETE /api/newsletters/:id — drafts only
router.delete("/:id", validate([idParam()]), async (req, res) => {
  sendSuccess(res, { message: "Draft deleted", data: await campaignService.deleteNewsletter(req.params.id) });
});

// POST /api/newsletters/:id/test — { email? }: to the admin's own email unless given
router.post(
  "/:id/test",
  validate([idParam(), body("email").optional({ values: "falsy" }).isEmail().withMessage("Enter a valid email address")]),
  async (req, res) => {
    const data = await campaignService.sendTest(req.params.id, req.body, req.user.userId);
    sendSuccess(res, { message: `Test sent to ${data.to}`, data });
  }
);

// POST /api/newsletters/:id/send — to every subscriber, once
router.post("/:id/send", validate([idParam()]), async (req, res) => {
  const data = await campaignService.sendNewsletter(req.params.id, req.user.userId);
  sendSuccess(res, { message: `Sending to ${data.recipientCount} subscribers`, data });
});

module.exports = router;
