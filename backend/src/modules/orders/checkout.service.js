const mongoose = require("mongoose");

const Address = require("../../models/Address");
const Cart = require("../../models/Cart");
const Order = require("../../models/Order");
const Payment = require("../../models/Payment");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const couponService = require("../coupons/coupon.service");
const promotionService = require("../promotions/promotion.service");
const inventoryService = require("../inventory/inventory.service");
const { priceItems, withDiscount } = require("../cart/pricing");
const { nextOrderNumber } = require("./orderNumber");
const { runAtomic } = require("../../utils/atomic");
const User = require("../../models/User");
const { notifyOrder } = require("../notifications/orderUpdates.service");
const { generateToken } = require("../../utils/jwt");
const commerce = require("../../config/commerce");
const holdService = require("./hold.service");
const { getSettings } = require("../settings/settings.service");
const { onlineMode } = require("../payments/razorpay");
const { formatRupees } = require("../../utils/money");

/**
 * Prices items for checkout, with a coupon when one is given. The quote
 * shown at checkout and the amount charged come from this same function.
 * `customer` is { userId } for an account, { guestEmail } for a guest.
 */
const priceLines = async (items, customer, couponCode) => {
  if (items.length === 0) {
    throw new AppError("Your cart is empty", 400);
  }

  const priced = await priceItems(items, customer);

  if (!couponCode) return { priced, coupon: null };

  // The coupon works on what is left after automatic promotions, counting
  // only the products it is for (straps, watches or both); the promotion
  // discount is shared over the lines by value.
  const { subtotal, promotionDiscount } = priced.summary;
  const buyable = priced.items.filter((line) => !line.issue);
  const subtotalFor = (appliesTo) => {
    const eligible = buyable
      .filter((line) => appliesTo === "both" || (appliesTo === "watches") === (line.kind === "watch"))
      .reduce((sum, line) => sum + line.lineTotal, 0);
    const promotionShare = subtotal ? Math.round((promotionDiscount * eligible) / subtotal) : 0;
    return Math.max(0, eligible - promotionShare);
  };
  const { coupon, discount, applied } = await couponService.evaluateCoupon(couponCode, {
    ...customer,
    subtotal: subtotal - promotionDiscount,
    subtotalFor,
  });

  return { priced: withDiscount(priced, { discount, coupon: applied }), coupon };
};

/** The customer's cart, priced. */
const priceCheckout = async (userId, couponCode) => {
  const cart = await Cart.findOne({ userId }).lean();
  return { cart, ...(await priceLines(cart?.items ?? [], { userId }, couponCode)) };
};

/** The priced cart as the checkout page shows it. */
const quote = async (userId, { couponCode } = {}) => (await priceCheckout(userId, couponCode)).priced;

/** A guest's browser cart, one line per strap (quantities added, capped like a cart's). */
const guestLines = (items = []) => {
  const byVariant = new Map();
  for (const { variantId, quantity } of items) {
    const id = String(variantId);
    byVariant.set(id, Math.min(commerce.maxQuantityPerItem, (byVariant.get(id) || 0) + quantity));
  }
  return [...byVariant].map(([variantId, quantity]) => ({ variantId, quantity }));
};

/** Guest checkout (D44): the browser cart priced; the email, once typed, checks per-customer limits. */
const guestQuote = async ({ items, couponCode, email }) =>
  (await priceLines(guestLines(items), email ? { guestEmail: email.trim().toLowerCase() } : {}, couponCode)).priced;

const toOrderItem = (line) => ({
  productId: line.product._id,
  variantId: line.variantId,
  productName: line.product.name,
  productSlug: line.product.slug,
  kind: line.kind || "strap",
  condition: line.condition ?? null,
  variantName: [line.color?.name, line.size].filter(Boolean).join(" · ") || null,
  sku: line.sku,
  image: line.image,
  quantity: line.quantity,
  unitPrice: line.unitPrice,
  lineTotal: line.lineTotal,
  isGift: Boolean(line.isGift),
  attributes: {
    material: line.material,
    colour: line.color?.name ?? null,
    lugWidth: line.lugWidth,
    strapLength: line.strapLength,
  },
});

const toShippingAddress = (address) => ({
  fullName: address.fullName,
  phone: address.phone,
  addressLine1: address.addressLine1,
  addressLine2: address.addressLine2,
  city: address.city,
  state: address.state,
  postalCode: address.postalCode,
  country: address.country,
});

const providerFor = (paymentMethod) => (paymentMethod === "cod" ? "cod" : onlineMode() === "razorpay" ? "razorpay" : "mockpay");

/**
 * Cash on delivery up to the store's limit (M11 Part 4: ₹15,000 by
 * default); above it, or when the limit is 0, the order is paid online.
 */
const assertPaymentAllowed = async (paymentMethod, total) => {
  if (paymentMethod !== "cod") {
    if (!onlineMode()) throw new AppError("Online payment is not available right now. Please choose cash on delivery.", 400);
    return;
  }
  const { codLimit } = await getSettings();
  if (!codLimit) throw new AppError("Cash on delivery is not available right now. Please pay online.", 400);
  if (total > codLimit) {
    throw new AppError(`Cash on delivery is available on orders up to ${formatRupees(codLimit)}. Please pay online.`, 400);
  }
};

const findReplay = (userId, idempotencyKey) =>
  idempotencyKey ? Order.findOne({ userId, idempotencyKey }) : null;

const isIdempotencyClash = (error) => error?.code === 11000 && Boolean(error.keyPattern?.idempotencyKey);

const assertBuyable = (priced) => {
  if (priced.summary.hasIssues) {
    throw new AppError(
      "Some items in your cart are no longer available in that quantity. Please review your cart.",
      409
    );
  }
};

/**
 * Creates the order, all or nothing: stock taken, ledger rows, offer and
 * coupon uses, order, payment record and sold counts; `afterCreate` adds
 * the caller's own step (emptying the account cart) to the same unit.
 */
const createOrder = async ({ userId, guestEmail = null, holder = null, priced, coupon, address, paymentMethod, notes, whatsappUpdates, idempotencyKey, afterCreate }) => {
  const { summary } = priced;
  await assertPaymentAllowed(paymentMethod, summary.total);
  // A vintage piece someone else is checking out with (M11 Part 4).
  const variantIds = priced.items.map((line) => line.variantId);
  await holdService.assertNotHeldByOthers(holder, variantIds);

  // Taken outside the transaction on purpose: a checkout that fails leaves a
  // gap in the numbers instead of rolling the counter back, which would hand
  // the same number to the next order. It also keeps parallel checkouts from
  // clashing on the counter inside their transactions.
  const orderNumber = await nextOrderNumber();

  const created = await runAtomic(async ({ onRollback }) => {
    const orderId = new mongoose.Types.ObjectId();

    for (const line of priced.items) {
      await inventoryService.takeForOrder(
        { variantId: line.variantId, quantity: line.quantity, name: line.product.name, orderId },
        onRollback
      );
    }

    // A free gift ships with the order and takes stock like any other line;
    // if the last one went while the customer was checking out, the order
    // goes ahead without it instead of failing.
    let gift = priced.gift;
    if (gift) {
      try {
        await inventoryService.takeForOrder({ variantId: gift.variantId, quantity: gift.quantity, name: gift.product.name, orderId }, onRollback);
      } catch (error) {
        if (error.statusCode !== 409) throw error;
        gift = null;
      }
    }
    const lines = gift ? [...priced.items, gift] : priced.items;
    const promotions = summary.promotions.filter((promotion) => gift || promotion.type !== "free_gift");

    // Each offer the order got takes one use (sets are not promotions).
    for (const promotion of promotions.filter((item) => item.type !== "set")) {
      await promotionService.redeem(promotion);
      onRollback(() => promotionService.release(promotion.promotionId));
    }

    if (coupon) {
      await couponService.redeem(coupon._id);
      onRollback(() => couponService.release(coupon.code));
    }

    const [created] = await Order.create([
      {
        _id: orderId,
        orderNumber,
        userId,
        guestEmail,
        items: lines.map(toOrderItem),
        shippingAddress: toShippingAddress(address),
        subtotal: summary.subtotal,
        promotionDiscount: summary.promotionDiscount,
        promotions: promotions.map(({ promotionId, title, type, discount }) => ({ promotionId, title, type, discount })),
        discount: summary.discount,
        shippingFee: summary.shipping,
        tax: summary.tax,
        total: summary.total,
        couponCode: coupon ? coupon.code : null,
        paymentMethod,
        notes,
        idempotencyKey: idempotencyKey || undefined,
        // Updates go to the delivery phone, only when the customer asked.
        whatsapp: whatsappUpdates ? { phone: address.phone, optedInAt: new Date() } : { phone: null, optedInAt: null },
        statusHistory: [{ status: "pending", by: userId, note: "Order placed" }],
      },
    ]);
    onRollback(() => Order.deleteOne({ _id: orderId }));

    const [payment] = await Payment.create([
      { orderId, userId, method: paymentMethod, provider: providerFor(paymentMethod), amount: summary.total },
    ]);
    onRollback(() => Payment.deleteOne({ _id: payment._id }));

    const soldByProduct = new Map();
    for (const line of priced.items) {
      const id = String(line.product._id);
      soldByProduct.set(id, (soldByProduct.get(id) || 0) + line.quantity);
    }
    const soldCount = (sign) =>
      Product.bulkWrite(
        [...soldByProduct].map(([id, quantity]) => ({
          updateOne: { filter: { _id: id }, update: { $inc: { soldCount: sign * quantity } } },
        }))
      );
    await soldCount(1);
    onRollback(() => soldCount(-1));

    if (afterCreate) await afterCreate(onRollback);

    return created;
  });

  // The pieces are sold: their holds end.
  await holdService.endHolds(variantIds);
  return created;
};

/**
 * Places an order from the customer's cart and empties the cart.
 *
 * A retry with the same Idempotency-Key returns the first order
 * (created: false) instead of charging twice.
 *
 * @returns {{ order, created: boolean }}
 */
const placeOrder = async (userId, { addressId, paymentMethod, couponCode, notes, whatsappUpdates }, idempotencyKey) => {
  const replay = await findReplay(userId, idempotencyKey);
  if (replay) return { order: replay, created: false };

  const address = await Address.findOne({ _id: addressId, userId }).lean();
  if (!address) throw new AppError("Address not found", 404);

  const { cart, priced, coupon } = await priceCheckout(userId, couponCode);
  assertBuyable(priced);

  try {
    const order = await createOrder({
      userId,
      holder: holdService.holderFor({ userId }),
      priced,
      coupon,
      address,
      paymentMethod,
      notes,
      whatsappUpdates,
      idempotencyKey,
      // A change like any other (see cart.service mutateCart), so an add racing the checkout retries.
      afterCreate: async (onRollback) => {
        await Cart.updateOne({ userId }, { $set: { items: [] }, $inc: { revision: 1 } });
        onRollback(() => Cart.updateOne({ userId }, { $set: { items: cart.items }, $inc: { revision: 1 } }));
      },
    });

    // Remember the choice for the next checkout.
    if (typeof whatsappUpdates === "boolean") await User.updateOne({ _id: userId }, { $set: { whatsappUpdates } });
    // An online order says "placed" once its payment succeeds (payment.service).
    if (paymentMethod === "cod") notifyOrder(order._id, "placed");

    return { order, created: true };
  } catch (error) {
    // The same checkout arrived twice at once; the other request won.
    if (isIdempotencyClash(error)) {
      return { order: await findReplay(userId, idempotencyKey), created: false };
    }
    throw error;
  }
};

// A guest keeps this link to their order (paying online, the confirmation
// page) for 30 days; after that they look it up with "Track order".
const GUEST_TOKEN_LIFE = "30d";

const guestTokenFor = async (order) =>
  generateToken(await User.findById(order.userId), { expiresIn: GUEST_TOKEN_LIFE });

/**
 * Guest checkout (D44): an order without an account. The browser sends its
 * cart, an email and the delivery address. The order belongs to a guest
 * user made for it (no email, phone or password, so nobody can sign in to
 * it), and the answer carries a token that opens only that order and its
 * payment.
 *
 * @returns {{ order, created: boolean, guestToken: string }}
 */
const placeGuestOrder = async ({ items, email, paymentMethod, couponCode, notes, whatsappUpdates, holdKey, ...address }, idempotencyKey) => {
  const guestEmail = email.trim().toLowerCase();

  if (idempotencyKey) {
    const replay = await Order.findOne({ guestEmail, idempotencyKey });
    if (replay) return { order: replay, created: false, guestToken: await guestTokenFor(replay) };
  }

  const { priced, coupon } = await priceLines(guestLines(items), { guestEmail }, couponCode);
  assertBuyable(priced);

  const guest = await User.create({ name: address.fullName, isGuest: true, guestEmail, whatsappUpdates: Boolean(whatsappUpdates) });
  try {
    const order = await createOrder({
      userId: guest._id,
      guestEmail,
      holder: holdService.holderFor({ holdKey }),
      priced,
      coupon,
      address: { ...address, country: "India" },
      paymentMethod,
      notes,
      whatsappUpdates,
      idempotencyKey,
    });
    if (paymentMethod === "cod") notifyOrder(order._id, "placed");
    return { order, created: true, guestToken: generateToken(guest, { expiresIn: GUEST_TOKEN_LIFE }) };
  } catch (error) {
    await User.deleteOne({ _id: guest._id });
    // The same checkout arrived twice at once; the other request won.
    if (isIdempotencyClash(error)) {
      const replay = await Order.findOne({ guestEmail, idempotencyKey });
      return { order: replay, created: false, guestToken: await guestTokenFor(replay) };
    }
    throw error;
  }
};

module.exports = {
  quote,
  placeOrder,
  guestQuote,
  placeGuestOrder,
};
