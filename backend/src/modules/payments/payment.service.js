const crypto = require("crypto");

const Order = require("../../models/Order");
const Payment = require("../../models/Payment");
const AppError = require("../../errors/AppError");
const { runAtomic } = require("../../utils/atomic");
const { notifyOrder } = require("../notifications/orderUpdates.service");
const { isStaff } = require("../../constants/permissions");

/*
 * A simulated online payment gateway ("mockpay"). The flow mirrors a real
 * gateway such as Razorpay, so a real one can replace it later:
 *   1. create: the store opens a payment attempt and gets a gateway order id
 *   2. the customer pays on the gateway's page (here: our mock page)
 *   3. verify: the store confirms the result and updates the order
 * There is no real money and no signature check, which is why this is a
 * demo feature only.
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

  const payment = await Payment.findOneAndUpdate(
    { orderId, userId, status: { $in: ["pending", "failed"] } },
    {
      $set: { providerOrderId: newReference("mockpay_order"), status: "pending", failureReason: null },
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
  };
};

const paidResult = async (payment) => ({
  payment,
  order: await Order.findById(payment.orderId).select("orderNumber orderStatus paymentStatus").lean(),
});

/**
 * Records the gateway's answer for the current attempt. Verifying a paid
 * payment again changes nothing, so a double-click or retry is safe.
 *
 * @param {{ paymentId, providerOrderId, outcome: "success" | "failure" }} input
 */
const verifyPayment = async (userId, { paymentId, providerOrderId, outcome }) => {
  const payment = await findOwnedPayment(paymentId, { userId, role: "customer" });

  if (payment.status === "paid") return paidResult(payment);

  if (payment.status !== "pending" || payment.providerOrderId !== providerOrderId) {
    throw new AppError("This payment attempt has ended. Start a new payment.", 400);
  }

  const order = await Order.findById(payment.orderId).select("orderStatus").lean();
  if (!order || order.orderStatus !== "pending") {
    throw new AppError("This order can no longer be paid", 400);
  }

  if (outcome === "failure") {
    await runAtomic(async ({ onRollback }) => {
      await Payment.updateOne(
        { _id: payment._id, status: "pending" },
        { $set: { status: "failed", failureReason: "The payment was declined (simulated)" } }
      );
      onRollback(() => Payment.updateOne({ _id: payment._id }, { $set: { status: "pending", failureReason: null } }));

      await Order.updateOne({ _id: payment.orderId, orderStatus: "pending" }, { $set: { paymentStatus: "failed" } });
    });

    return paidResult(await findOwnedPayment(paymentId, { userId, role: "customer" }));
  }

  await runAtomic(async ({ onRollback }) => {
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: "pending", providerOrderId },
      { $set: { status: "paid", paidAt: new Date(), transactionId: newReference("mockpay_txn") } },
      { returnDocument: "after" }
    );

    // A parallel verify already finished this attempt.
    if (!updated) return;

    onRollback(() =>
      Payment.updateOne({ _id: payment._id }, { $set: { status: "pending", paidAt: null, transactionId: null } })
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
  });

  // Paid: now the order counts as placed (sent once, even if verified twice).
  notifyOrder(payment.orderId, "placed");

  return paidResult(await findOwnedPayment(paymentId, { userId, role: "customer" }));
};

const getPayment = (paymentId, user) => findOwnedPayment(paymentId, user);

module.exports = {
  createPayment,
  verifyPayment,
  getPayment,
};
