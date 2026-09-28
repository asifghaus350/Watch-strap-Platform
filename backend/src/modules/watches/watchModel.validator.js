const { query } = require("express-validator");

const {
  objectIdField,
  optionalObjectId,
  requiredString,
  optionalString,
  slugField,
} = require("../../utils/validators");

const listWatchModelRules = [
  query("seriesId").optional().isMongoId().withMessage("Invalid seriesId"),
];

/** @param {boolean} partial true for update (seriesId then moves the model) */
const watchModelRules = (partial) => [
  partial
    ? optionalObjectId("seriesId", "seriesId")
    : objectIdField("seriesId", false, "Watch series"),
  requiredString("name", partial, "Watch model name"),
  slugField(partial, "Watch model slug"),
  optionalString("image", "Image"),
];

module.exports = {
  listWatchModelRules,
  createWatchModelRules: watchModelRules(false),
  updateWatchModelRules: watchModelRules(true),
};
