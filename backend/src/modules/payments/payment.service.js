const crypto = require("crypto");

const Order = require("../../models/Order");
const Payment = require("../../models/Payment");
const AppError = require("../../errors/AppError");
const { runAtomic } = require("../../utils/atomic");
const { notifyOrder } = require("../notifications/orderUpdates.service");
const { isStaff } = require("../../constants/permissions");
const razorpay = require("./razorpay");

/*
 * Online payment, in three steps:
 *   1. create: the store opens a payment attempt and gets a gateway order id
 *   2. the customer pays on the gateway's page
 *   3. verify: the store confirms the result and updates the order
 * With Razorpay keys (D42) the gateway is Razorpay: its checkout opens in
 * the page, and verify checks the signature and the payment itself; its
 * webhook confirms payments whose tab was closed. Without keys,
 * development and tests use a simulated gateway ("mockpay": no money, no
 * signature), and production has no online payment.
 * Orders paid online keep paymentMethod "mock" whichever gateway is used.
 */

const newReference = (prefix) => `${prefix}_${crypto.randomBytes(8).toString("hex")}`;

const PUBLIC_FIELDS = "orderId method provider providerOrderId transactionId amount currency status attempts failureReason paidAt refundedAt createdAt";

const findOwnedPayment = async (paymentId, user) => {
  const filter = { _id: paymentId };
  if (!isStaff(user)) filter.userId = user.userId;

  const payment = await Payment.findOne(filter).select(PUBLIC_FIELDS);
  if (!payment) throw new AppError("Payment not found", 404);
  return payment;
};

/** Opens a new payment attempt for an unpaid online order. */
const createPayment = async (userId, orderId) => {
  const order = await Order.findOne({ _id: orderId, userId }).lean();
  if (!order) throw new AppError("Order not found", 404);

  if (order.paymentMethod !== "mock") {
    throw new AppError("This order is paid in cash on delivery", 400);
  }
  if (order.paymentStatus === "paid") {
    throw new AppError("This order is already paid", 400);
  }
  if (order.orderStatus !== "pending") {
    throw new AppError(`This order is ${order.orderStatus} and cannot be paid`, 400);
  }

  const mode = razorpay.onlineMode();
  if (!mode) throw new AppError("Online payment is not available right now.", 503);
  const live = mode === "razorpay";
  const providerOrderId = live
    ? await razorpay.createGatewayOrder({ amount: order.total, receipt: order.orderNumber, notes: { orderId: String(order._id) } })
    : newReference("mockpay_order");

  const payment = await Payment.findOneAndUpdate(
    { orderId, userId, status: { $in: ["pending", "failed"] } },
    {
      $set: { provider: live ? "razorpay" : "mockpay", providerOrderId, status: "pending", failureReason: null },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after" }
  ).select(PUBLIC_FIELDS);

  if (!payment) throw new AppError("This order cannot be paid right now", 409);

  if (order.paymentStatus === "failed") {
    await Order.updateOne({ _id: orderId, paymentStatus: "failed" }, { $set: { paymentStatus: "pending" } });
  }

  return {
    paymentId: payment._id,
    orderId,
    orderNumber: order.orderNumber,
    amount: payment.amount,
    currency: payment.currency,
    provider: payment.provider,
    providerOrderId: payment.providerOrderId,
    // What Razorpay's checkout needs to open (not secret).
    ...(live
      ? {
          keyId: razorpay.keyId(),
          prefill: { name: order.shippingAddress?.fullName ?? "", contact: order.shippingAddress?.phone ?? "", email: order.guestEmail ?? "" },
        }
      : {}),
  };
};

const paidResult = async (payment) => ({
  payment,
  order: await Order.findById(payment.orderId).select("orderNumber orderStatus paymentStatus").lean(),
});

/**
 * Marks the attempt paid and confirms the order (once: a second call, or
 * the webhook after the browser, finds it paid and does nothing).
 */
const markPaid = async (payment, transactionId) => {
  let paidNow = false;
  await runAtomic(async ({ onRollback }) => {
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["pending", "failed"] }, providerOrderId: payment.providerOrderId },
      { $set: { status: "paid", paidAt: new Date(), transactionId, failureReason: null } },
      { returnDocument: "after" }
    );

    // A parallel verify already finished this attempt.
    if (!updated) return;

    onRollback(() =>
      Payment.updateOne({ _id: payment._id }, { $set: { status: payment.status, paidAt: null, transactionId: null } })
    );

    const confirmed = await Order.updateOne(
      { _id: payment.orderId, orderStatus: "pending" },
      {
        $set: { paymentStatus: "paid", orderStatus: "confirmed" },
        $push: { statusHistory: { status: "confirmed", at: new Date(), by: null, note: "Online payment received" } },
      }
    );

    if (confirmed.modifiedCount === 0) {
      throw new AppError("This order can no longer be paid", 400);
    }
    paidNow = true;
  });

  // Paid: now the order counts as placed (sent once, even if verified twice).
  if (paidNow) notifyOrder(payment.orderId, "placed");
};

/**
 * Money taken for an order that can no longer be paid (cancelled in the
 * meantime) goes straight back.
 */
const markPaidOrRefund = async (payment, transactionId) => {
  try {
    await markPaid(payment, transactionId);
  } catch (error) {
    if (payment.provider !== "razorpay") throw error;
    const refundId = await razorpay
      .refund({ gatewayPaymentId: transactionId, amount: payment.amount, note: "Order no longer payable" })
      .catch(() => null);
    await Payment.updateOne(
      { _id: payment._id, status: { $ne: "paid" } },
      {
        $set: {
          status: "failed",
          transactionId,
          refundId,
          failureReason: refundId ? "Paid after the order closed; refunded" : "Paid after the order closed; refund it from the Razorpay dashboard",
        },
      }
    );
    throw new AppError("This order can no longer be paid. The money taken will be refunded.", 400);
  }
};

/**
 * Records the gateway's answer for the current attempt. Verifying a paid
 * payment again changes nothing, so a double-click or retry is safe.
 *
 * @param {{ paymentId, providerOrderId, outcome: "success" | "failure", gatewayPaymentId?, signature? }} input
 *   With Razorpay, a success carries its payment id and signature.
 */
const verifyPayment = async (userId, { paymentId, providerOrderId, outcome, gatewayPaymentId, signature }) => {
  const payment = await findOwnedPayment(paymentId, { userId, role: "customer" });

  if (payment.status === "paid") return paidResult(payment);

  if (payment.status !== "pending" || payment.providerOrderId !== providerOrderId) {
    throw new AppError("This payment attempt has ended. Start a new payment.", 400);
  }

  const order = await Order.findById(payment.orderId).select("orderStatus").lean();
  if (!order || order.orderStatus !== "pending") {
    throw new AppError("This order can no longer be paid", 400);
  }

  const live = payment.provider === "razorpay";
  // A simulated attempt is never accepted once a real gateway (or production) is on.
  if (!live && razorpay.onlineMode() !== "demo") {
    throw new AppError("This payment attempt has ended. Start a new payment.", 400);
  }

  if (outcome === "failure") {
    await runAtomic(async ({ onRollback }) => {
      await Payment.updateOne(
        { _id: payment._id, status: "pending" },
        { $set: { status: "failed", failureReason: live ? "The payment did not go through" : "The payment was declined (simulated)" } }
      );
      onRollback(() => Payment.updateOne({ _id: payment._id }, { $set: { status: "pending", failureReason: null } }));

      await Order.updateOne({ _id: payment.orderId, orderStatus: "pending" }, { $set: { paymentStatus: "failed" } });
    });

    return paidResult(await findOwnedPayment(paymentId, { userId, role: "customer" }));
  }

  const full = await Payment.findById(payment._id).lean();
  const transactionId = live
    ? await razorpay.checkPayment({ gatewayOrderId: providerOrderId, gatewayPaymentId, signature, amount: full.amount })
    : newReference("mockpay_txn");
  await markPaidOrRefund(full, transactionId);

  return paidResult(await findOwnedPayment(paymentId, { userId, role: "customer" }));
};

const getPayment = (paymentId, user) => findOwnedPayment(paymentId, user);

/**
 * Razorpay's webhook: a payment captured after the customer closed the
 * tab still confirms its order. Other events are acknowledged and ignored.
 */
const handleRazorpayWebhook = async (rawBody, signature, event) => {
  if (!razorpay.webhookSignatureValid(rawBody, signature)) throw new AppError("Invalid signature", 400);
  if (!["payment.captured", "order.paid"].includes(event?.event)) return { handled: false };

  const entity = event.payload?.payment?.entity;
  const payment = entity?.order_id ? await Payment.findOne({ provider: "razorpay", providerOrderId: entity.order_id }).lean() : null;
  if (!payment || payment.status === "paid" || entity.amount !== payment.amount) return { handled: false };

  // A closed order: markPaidOrRefund sends the money back; Razorpay only needs our 200.
  await markPaidOrRefund(payment, entity.id).catch(() => {});
  return { handled: true };
};

module.exports = {
  createPayment,
  verifyPayment,
  getPayment,
  handleRazorpayWebhook,
};
