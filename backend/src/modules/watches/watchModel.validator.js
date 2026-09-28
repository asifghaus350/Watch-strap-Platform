const { query } = require("express-validator");

const { objectIdField, requiredString, slugField } = require("../../utils/validators");

const listWatchModelRules = [
  query("seriesId").optional().isMongoId().withMessage("Invalid seriesId"),
];

const createWatchModelRules = [
  objectIdField("seriesId", false, "Watch series"),
  requiredString("name", false, "Watch model name"),
  slugField(false, "Watch model slug"),
];

module.exports = { listWatchModelRules, createWatchModelRules };
