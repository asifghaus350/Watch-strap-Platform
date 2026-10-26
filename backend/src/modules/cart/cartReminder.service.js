const crypto = require("crypto");

const Cart = require("../../models/Cart");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { priceItems } = require("./pricing");
const { getSettings } = require("../settings/settings.service");
const { appUrl, canSendEmail, sendEmail } = require("../email/mailer");
const { cartReminderEmail } = require("../email/templates");
const { formatRupees } = require("../../utils/money");

/**
 * "You left something in your cart" (E50): one email to a signed-in
 * customer whose cart has not changed for Store settings' cartReminderHours.
 * A cart is claimed (reminderSentAt) before the email goes, so two servers
 * never send it twice; any later change to the cart clears the claim
 * (cart.service mutateCart), so a changed cart can be reminded once more.
 * Carts left for longer than LOOK_BACK_HOURS are not chased, so turning
 * the feature on does not email every old cart.
 */
const LOOK_BACK_HOURS = 72;
const BATCH = 100;
const EVERY_MINUTES = 15;

/** The key in the email's "stop these emails" link: from the user id and the server secret, nothing stored. */
const reminderKey = (userId) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`cart-reminder:${userId}`).digest("hex").slice(0, 32);

const sameKey = (given, userId) => {
  const expected = Buffer.from(reminderKey(userId));
  const sent = Buffer.from(String(given || ""));
  return sent.length === expected.length && crypto.timingSafeEqual(sent, expected);
};

const unsubscribeUrl = (userId) => appUrl(`/cart-reminders/off?u=${userId}&key=${reminderKey(userId)}`);

/** Who may get a reminder: an active, signed-up customer with an email who did not turn them off. */
const canRemind = (user) => user && user.email && user.isActive && !user.isGuest && !user.deletedAt && user.role === "customer" && user.cartReminders !== false;

/**
 * Sends the reminders that are due. Returns how many went out. Safe to run
 * on several servers at once and as often as wanted.
 */
const sendCartReminders = async (now = new Date()) => {
  const settings = await getSettings();
  if (!settings.cartReminders || !canSendEmail()) return 0;
  const due = new Date(now.getTime() - settings.cartReminderHours * 60 * 60 * 1000);
  const oldest = new Date(now.getTime() - LOOK_BACK_HOURS * 60 * 60 * 1000);

  const carts = await Cart.find({ "items.0": { $exists: true }, reminderSentAt: null, updatedAt: { $lte: due, $gte: oldest } })
    .sort({ updatedAt: 1 })
    .limit(BATCH)
    .lean();
  let sent = 0;

  for (const cart of carts) {
    const user = await User.findById(cart.userId).select("name email role isActive isGuest deletedAt cartReminders").lean();
    if (!canRemind(user)) continue;

    // Claimed only if the cart is still the one we read (no change in between).
    const claimed = await Cart.updateOne(
      { _id: cart._id, reminderSentAt: null, revision: cart.revision ?? null },
      { $set: { reminderSentAt: now } },
      { timestamps: false }
    );
    if (!claimed.modifiedCount) continue;

    try {
      const priced = await priceItems(cart.items, { userId: cart.userId });
      const lines = priced.items.filter((line) => !line.issue && line.product);
      if (!lines.length) continue; // Nothing in it can be bought now: no point asking.
      const off = unsubscribeUrl(user._id);
      await sendEmail({
        to: user.email,
        ...cartReminderEmail({
          storeName: settings.storeName,
          name: user.name.split(" ")[0],
          lines: lines.map((line) => `${line.quantity} × ${line.product.name}${line.color?.name ? ` (${line.color.name})` : ""}: ${formatRupees(line.lineTotal)}`),
          total: formatRupees(priced.summary.total),
          url: appUrl("/cart"),
          unsubscribeUrl: off,
        }),
        headers: { "List-Unsubscribe": `<${off}>` },
      });
      sent += 1;
    } catch (error) {
      console.error(`[cart reminders] ${cart._id}: ${error.message}`);
      // Not sent: free the cart so the next run tries again.
      await Cart.updateOne({ _id: cart._id, reminderSentAt: now }, { $set: { reminderSentAt: null } }, { timestamps: false }).catch(() => {});
    }
  }
  return sent;
};

/** From the email's link: no more cart reminders for this account. */
const turnOffReminders = async ({ userId, key }) => {
  if (!sameKey(key, userId)) throw new AppError("This link is not valid", 400);
  const user = await User.findByIdAndUpdate(userId, { $set: { cartReminders: false } }, { returnDocument: "after" }).select("_id").lean();
  if (!user) throw new AppError("This link is not valid", 400);
};

let timer = null;

/** Runs sendCartReminders every EVERY_MINUTES (server.js; never in tests). */
const startCartReminders = () => {
  if (timer) return;
  const run = () => sendCartReminders().catch((error) => console.error("[cart reminders]", error.message));
  timer = setInterval(run, EVERY_MINUTES * 60 * 1000);
  timer.unref();
  run();
};

module.exports = { sendCartReminders, turnOffReminders, startCartReminders, reminderKey, LOOK_BACK_HOURS };
