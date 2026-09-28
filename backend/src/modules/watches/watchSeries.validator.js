const {
  idParam,
  requiredString,
  slugField,
  optionalObjectId,
} = require("../../utils/validators");

const idRules = [idParam()];

// POST /api/watch-brands/:id/series — the brand comes from the route.
const createWatchSeriesRules = [
  idParam(),
  requiredString("name", false, "Watch series name"),
  slugField(false, "Watch series slug"),
];

// PUT /api/watch-series/:id — brandId moves the series to another brand.
const updateWatchSeriesRules = [
  optionalObjectId("brandId", "brandId"),
  requiredString("name", true, "Watch series name"),
  slugField(true, "Watch series slug"),
];

module.exports = {
  brandIdRules: idRules,
  seriesIdRules: idRules,
  createWatchSeriesRules,
  updateWatchSeriesRules,
};
