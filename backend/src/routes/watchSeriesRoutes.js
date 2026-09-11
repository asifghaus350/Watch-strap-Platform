const express = require("express");

const {
  getWatchSeriesByBrand,
} = require("../controllers/watchSeriesController");

const router = express.Router();

router.get("/brand/:id", getWatchSeriesByBrand);

module.exports = router;