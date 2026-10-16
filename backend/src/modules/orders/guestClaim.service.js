const Order = require("../../models/Order");
const Payment = require("../../models/Payment");
const User = require("../../models/User");

/**
 * Moves guest checkout orders (D44) into an account with the same email,
 * once the account has proved the email is theirs (verified by the emailed
 * link, a password reset or Google). Without that proof anyone could sign
 * up with someone else's email and read their orders.
 *
 * Runs when the email is verified and at every sign-in, so a guest order
 * placed later with a verified account's email moves in at the next
 * sign-in. The order's payment, its history and per-customer coupon and
 * offer counts follow; the guest users left without orders are removed.
 *
 * @returns {Promise<number>} how many orders moved
 */
const claimGuestOrders = async (user) => {
  if (!user?.email || !user.emailVerifiedAt || user.isGuest) return 0;

  const orders = await Order.find({ guestEmail: user.email }).select("_id userId").lean();
  if (!orders.length) return 0;

  const orderIds = orders.map((order) => order._id);
  const guestIds = [...new Map(orders.map((order) => [String(order.userId), order.userId])).values()];

  // The history's "placed by" moves to the account too.
  await Order.updateMany(
    { _id: { $in: orderIds } },
    { $set: { userId: user._id, guestEmail: null, "statusHistory.$[byGuest].by": user._id } },
    { arrayFilters: [{ "byGuest.by": { $in: guestIds } }] }
  );
  await Payment.updateMany({ orderId: { $in: orderIds } }, { $set: { userId: user._id } });

  // A guest user belongs to one order; remove the ones now empty.
  const stillUsed = new Set((await Order.distinct("userId", { userId: { $in: guestIds } })).map(String));
  await User.deleteMany({ _id: { $in: guestIds.filter((id) => !stillUsed.has(String(id))) }, isGuest: true });

  return orders.length;
};

/** The same, without ever failing the sign-in it runs in. */
const claimGuestOrdersQuietly = (user) =>
  claimGuestOrders(user).catch((error) => {
    console.error(`[guest orders] Could not move guest orders into ${user?.email}: ${error.message}`);
    return 0;
  });

module.exports = { claimGuestOrders, claimGuestOrdersQuietly };
