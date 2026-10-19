const Reservation = require("../../models/Reservation");
const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const { getSettings } = require("../settings/settings.service");

// One shopper holds at most this many pieces at a time (a checkout, not a shelf).
const MAX_HOLDS = 3;

/**
 * Vintage holds (M11 Part 4). Starting checkout with a vintage piece holds
 * it for this shopper for a few minutes (store setting vintageHoldMinutes);
 * nobody else can order it meanwhile. The hold ends when the order is
 * placed, when the shopper leaves checkout, or when the time runs out.
 * Stock 1 is still taken atomically at checkout, as for every product.
 */

/** Which of these variants are vintage pieces, with their names. */
const vintageVariants = async (variantIds) => {
  if (!variantIds.length) return [];
  const variants = await ProductVariant.find({ _id: { $in: variantIds }, productKind: "watch" }).select("productId").lean();
  const products = await Product.find({ _id: { $in: variants.map((variant) => variant.productId) }, condition: "vintage" }).select("name").lean();
  const nameOf = new Map(products.map((product) => [String(product._id), product.name]));
  return variants
    .filter((variant) => nameOf.has(String(variant.productId)))
    .map((variant) => ({ variantId: String(variant._id), productName: nameOf.get(String(variant.productId)) }));
};

/** Live holds by someone other than `holder`, by variant. */
const heldByOthers = async (holder, variantIds, now = new Date()) => {
  const rows = await Reservation.find({ variantId: { $in: variantIds }, expiresAt: { $gt: now }, holder: { $ne: holder ?? "" } })
    .select("variantId expiresAt")
    .lean();
  return new Map(rows.map((row) => [String(row.variantId), row.expiresAt]));
};

/**
 * Holds the vintage pieces among `variantIds` for `holder`, or renews the
 * holds they already have. Pieces someone else is holding come back in
 * `reserved` (with when their hold ends).
 * @returns {{ minutes, holds: Array<{ variantId, productName, expiresAt }>, reserved: Array<{ variantId, productName, until }> }}
 */
const holdForCheckout = async (holder, variantIds) => {
  const pieces = (await vintageVariants([...new Set(variantIds.map(String))])).slice(0, MAX_HOLDS);
  const { vintageHoldMinutes: minutes } = await getSettings();
  const now = new Date();
  const length = minutes * 60 * 1000;
  const holds = [];
  const reserved = [];

  // Pieces this shopper no longer checks out with go back.
  await Reservation.deleteMany({ holder, variantId: { $nin: pieces.map((piece) => piece.variantId) } });

  for (const piece of pieces) {
    try {
      const mine = await Reservation.findOne({ variantId: piece.variantId, holder, expiresAt: { $gt: now } }).lean();
      // A renewal never goes past twice the hold from when it started.
      const heldSince = mine?.heldSince ?? now;
      const expiresAt = new Date(Math.min(now.getTime() + length, new Date(heldSince).getTime() + 2 * length));
      if (mine && expiresAt <= now) {
        reserved.push({ ...piece, until: mine.expiresAt });
        continue;
      }
      // Take the hold when it is free, ours already, or run out.
      await Reservation.findOneAndUpdate(
        { variantId: piece.variantId, $or: [{ holder }, { expiresAt: { $lte: now } }] },
        { $set: { holder, expiresAt, heldSince } },
        { upsert: true, returnDocument: "after" }
      );
      holds.push({ ...piece, expiresAt });
    } catch (error) {
      // Someone else holds it: the upsert collides with their hold.
      if (error.code !== 11000) throw error;
      const theirs = await Reservation.findOne({ variantId: piece.variantId }).select("expiresAt").lean();
      reserved.push({ ...piece, until: theirs?.expiresAt ?? null });
    }
  }
  return { minutes, holds, reserved };
};

/** The shopper leaves checkout: their holds end now. */
const releaseHolds = (holder) => Reservation.deleteMany({ holder });

/**
 * At order time: refuses vintage pieces someone else is holding. Runs
 * before stock is taken.
 */
const assertNotHeldByOthers = async (holder, variantIds) => {
  const pieces = await vintageVariants(variantIds.map(String));
  if (!pieces.length) return;
  const others = await heldByOthers(holder, pieces.map((piece) => piece.variantId));
  const blocked = pieces.find((piece) => others.has(piece.variantId));
  if (blocked) {
    throw new AppError(`${blocked.productName} is reserved: another shopper is checking out with it. It comes back if they do not buy it within a few minutes.`, 409);
  }
};

/** After the order: the pieces are sold, their holds go. */
const endHolds = (variantIds) => Reservation.deleteMany({ variantId: { $in: variantIds } });

/** Live holds among these variants (for "Reserved" on listings and pages). */
const liveHolds = async (variantIds, now = new Date()) => {
  if (!variantIds.length) return new Set();
  const rows = await Reservation.find({ variantId: { $in: variantIds }, expiresAt: { $gt: now } }).select("variantId").lean();
  return new Set(rows.map((row) => String(row.variantId)));
};

/** "user:<id>" for an account, "guest:<key>" for a guest browser, null without either. */
const holderFor = ({ userId, holdKey }) => (userId ? `user:${userId}` : holdKey ? `guest:${holdKey}` : null);

module.exports = { MAX_HOLDS, holdForCheckout, releaseHolds, assertNotHeldByOthers, endHolds, liveHolds, holderFor, vintageVariants };
