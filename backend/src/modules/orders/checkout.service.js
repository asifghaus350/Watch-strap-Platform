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

/**
 * Prices the customer's cart, with a coupon when one is given. The quote
 * shown at checkout and the amount charged come from this same function.
 */
const priceCheckout = async (userId, couponCode) => {
  const cart = await Cart.findOne({ userId }).lean();
  const items = cart?.items ?? [];

  if (items.length === 0) {
    throw new AppError("Your cart is empty", 400);
  }

  const priced = await priceItems(items, { userId });

  if (!couponCode) return { cart, priced, coupon: null };

  // The coupon works on what is left after automatic promotions.
  const { coupon, discount, applied } = await couponService.evaluateCoupon(couponCode, {
    userId,
    subtotal: priced.summary.subtotal - priced.summary.promotionDiscount,
  });

  return { cart, priced: withDiscount(priced, { discount, coupon: applied }), coupon };
};

/** The priced cart as the checkout page shows it. */
const quote = async (userId, { couponCode } = {}) => (await priceCheckout(userId, couponCode)).priced;

const toOrderItem = (line) => ({
  productId: line.product._id,
  variantId: line.variantId,
  productName: line.product.name,
  productSlug: line.product.slug,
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

const PROVIDERS = { cod: "cod", mock: "mockpay" };

const findReplay = (userId, idempotencyKey) =>
  idempotencyKey ? Order.findOne({ userId, idempotencyKey }) : null;

const isIdempotencyClash = (error) => error?.code === 11000 && Boolean(error.keyPattern?.idempotencyKey);

/**
 * Places an order from the customer's cart, all or nothing: stock taken,
 * ledger rows, coupon use, order, payment record and emptied cart.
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

  if (priced.summary.hasIssues) {
    throw new AppError(
      "Some items in your cart are no longer available in that quantity. Please review your cart.",
      409
    );
  }

  const { summary } = priced;

  // Taken outside the transaction on purpose: a checkout that fails leaves a
  // gap in the numbers instead of rolling the counter back, which would hand
  // the same number to the next order. It also keeps parallel checkouts from
  // clashing on the counter inside their transactions.
  const orderNumber = await nextOrderNumber();

  try {
    const order = await runAtomic(async ({ onRollback }) => {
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
        { orderId, userId, method: paymentMethod, provider: PROVIDERS[paymentMethod], amount: summary.total },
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

      // A change like any other (see cart.service mutateCart), so an add racing the checkout retries.
      await Cart.updateOne({ userId }, { $set: { items: [] }, $inc: { revision: 1 } });
      onRollback(() => Cart.updateOne({ userId }, { $set: { items: cart.items }, $inc: { revision: 1 } }));

      return created;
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

module.exports = {
  quote,
  placeOrder,
};
