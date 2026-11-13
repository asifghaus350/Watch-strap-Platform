const Coupon = require("../../models/Coupon");
const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { formatRupees } = require("../../utils/money");

const normalizeCode = (code) => String(code || "").trim().toUpperCase();

/**
 * Discount in paise for a subtotal, capped at maximumDiscount and the
 * subtotal. Percentage discounts are rounded down to whole rupees, so
 * totals stay in whole rupees (10% of ₹2,499 is ₹249, not ₹249.90).
 */
const discountFor = (coupon, subtotal) => {
  const raw =
    coupon.discountType === "percentage"
      ? Math.floor((subtotal * coupon.discountValue) / 100 / 100) * 100
      : coupon.discountValue;

  const capped = coupon.maximumDiscount === null ? raw : Math.min(raw, coupon.maximumDiscount);

  return Math.min(capped, subtotal);
};

/** What the customer sees about an applied coupon. */
const toApplied = (coupon) => ({
  code: coupon.code,
  description: coupon.description || null,
  discountType: coupon.discountType,
  appliesTo: coupon.appliesTo || "straps",
  discountValue: coupon.discountValue,
});

// Orders that count towards a coupon's per-customer limit.
const REDEEMED_STATUSES = { $nin: ["cancelled"] };

/**
 * Checks every coupon rule and returns the discount for this subtotal.
 * Throws a 400 whose message tells the customer why the code cannot be used.
 */
const evaluateCoupon = async (code, { userId, guestEmail, subtotal: total, subtotalFor, now = new Date() }) => {
  const coupon = await Coupon.findOne({ code: normalizeCode(code) }).lean();

  if (!coupon || !coupon.isActive) {
    throw new AppError("This coupon code is not valid", 400);
  }

  // A coupon counts only the products it is for (M11): straps, watches or both.
  const appliesTo = coupon.appliesTo || "straps";
  const subtotal = subtotalFor ? subtotalFor(appliesTo) : total;
  if (subtotalFor && subtotal <= 0) {
    throw new AppError(appliesTo === "watches" ? "This coupon is for watches only" : "This coupon is for straps only", 400);
  }

  if (coupon.startAt && now < coupon.startAt) {
    throw new AppError("This coupon is not active yet", 400);
  }

  if (coupon.endAt && now > coupon.endAt) {
    throw new AppError("This coupon has expired", 400);
  }

  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError("This coupon has reached its usage limit", 400);
  }

  if (subtotal < coupon.minimumOrderValue) {
    throw new AppError(
      `Add items worth ${formatRupees(coupon.minimumOrderValue - subtotal)} more to use this coupon`,
      400
    );
  }

  // A guest checkout counts the orders placed with its email (D44); a guest
  // quote before the email is typed is checked again when the order is placed.
  if (coupon.perUserLimit !== null && (userId || guestEmail)) {
    const used = await Order.countDocuments({
      ...(guestEmail ? { guestEmail } : { userId }),
      couponCode: coupon.code,
      orderStatus: REDEEMED_STATUSES,
    });

    if (used >= coupon.perUserLimit) {
      throw new AppError("You have already used this coupon", 400);
    }
  }

  return { coupon, discount: discountFor(coupon, subtotal), applied: toApplied(coupon) };
};

/**
 * Counts one redemption. The condition re-checks the usage limit at the
 * moment of writing, so two customers cannot both take the last use.
 */
const redeem = async (couponId) => {
  const result = await Coupon.updateOne(
    {
      _id: couponId,
      $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }],
    },
    { $inc: { usedCount: 1 } }
  );

  if (result.modifiedCount === 0) {
    throw new AppError("This coupon has just reached its usage limit", 409);
  }
};

/** Gives a redemption back (order cancelled, or checkout rolled back). */
const release = (code) =>
  Coupon.updateOne({ code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });

/* ---------- Admin ---------- */

const findCouponOrThrow = async (id) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) throw new AppError("Coupon not found", 404);
  return coupon;
};

/**
 * "Offers available" (public): live coupons the store chose to show, that
 * have started, not ended and still have uses left. Only what a shopper
 * needs to read and type; per-customer limits are checked at checkout.
 */
const PUBLIC_OFFER_FIELDS = "code description discountType discountValue appliesTo minimumOrderValue maximumDiscount endAt";
const listPublicOffers = async (now = new Date()) =>
  Coupon.find({
    isActive: true,
    showOnSite: true,
    $and: [
      { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
      { $or: [{ endAt: null }, { endAt: { $gt: now } }] },
      { $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
    ],
  })
    .select(PUBLIC_OFFER_FIELDS)
    .sort({ minimumOrderValue: 1, createdAt: -1 })
    .limit(10)
    .lean()
    .then((coupons) => coupons.map(({ _id, ...coupon }) => ({ _id, ...coupon, appliesTo: coupon.appliesTo || "straps" })));

const listCoupons = async ({ search, isActive, page = 1, limit = 10 }) => {
  const filter = {};
  if (search) filter.code = { $regex: normalizeCode(search).replace(/[^A-Z0-9_-]/g, ""), $options: "i" };
  if (isActive !== undefined) filter.isActive = isActive;

  const [items, total] = await Promise.all([
    Coupon.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Coupon.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const getCoupon = (id) => findCouponOrThrow(id);

const createCoupon = (data) => Coupon.create(data);

const updateCoupon = async (id, data) => {
  const coupon = await findCouponOrThrow(id);
  Object.assign(coupon, data);
  await coupon.save();
  return coupon;
};

const setCouponStatus = async (id, isActive) => {
  const coupon = await findCouponOrThrow(id);
  coupon.isActive = isActive;
  await coupon.save();
  return coupon;
};

module.exports = {
  listPublicOffers,
  normalizeCode,
  discountFor,
  evaluateCoupon,
  redeem,
  release,
  listCoupons,
  getCoupon,
  createCoupon,
  updateCoupon,
  setCouponStatus,
};
