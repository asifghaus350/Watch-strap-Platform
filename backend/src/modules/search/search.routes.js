const express = require("express");
const { query } = require("express-validator");

const searchService = require("./search.service");
const validate = require("../../middleware/validate");
const { sendSuccess } = require("../../utils/response");

const router = express.Router();

// GET /api/search/suggest?q= — suggestions while typing (2 to 60 characters)
router.get(
  "/suggest",
  validate([
    query("q")
      .isString()
      .withMessage("Type something to search")
      .bail()
      .trim()
      .isLength({ min: 2, max: 60 })
      .withMessage("Type 2 to 60 characters"),
  ]),
  async (req, res) => {
    // Browsers may reuse a suggestion for a minute.
    res.setHeader("Cache-Control", "public, max-age=60");
    sendSuccess(res, { message: "Suggestions", data: await searchService.suggest(String(req.query.q)) });
  }
);

module.exports = router;
