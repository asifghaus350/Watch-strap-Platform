const PromoTile = require("../../models/PromoTile");

/** On now: switched on, started (or no start) and not ended. */
const liveFilter = (now = new Date()) => ({
  isActive: true,
  $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }],
});

/** The live tiles of one placement (M11 Part 2), in their order. */
const liveTiles = (placement) =>
  PromoTile.find({ ...liveFilter(), placement }).sort({ position: 1, createdAt: 1 }).select("-__v").lean();

module.exports = { liveFilter, liveTiles };
