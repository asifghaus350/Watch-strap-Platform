const Address = require("../../models/Address");
const AuthToken = require("../../models/AuthToken");
const Cart = require("../../models/Cart");
const GalleryPhoto = require("../../models/GalleryPhoto");
const Order = require("../../models/Order");
const OtpCode = require("../../models/OtpCode");
const Reservation = require("../../models/Reservation");
const ReturnRequest = require("../../models/ReturnRequest");
const SavedWatch = require("../../models/SavedWatch");
const StockAlert = require("../../models/StockAlert");
const Subscriber = require("../../models/Subscriber");
const SupportRequest = require("../../models/SupportRequest");
const User = require("../../models/User");
const Wishlist = require("../../models/Wishlist");
const AppError = require("../../errors/AppError");
const { OPEN_RETURN_STATUSES } = require("../../constants/enums");
const { isStaff } = require("../../constants/permissions");
const { appUrl, sendEmail } = require("../email/mailer");
const { accountDeletedEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");

/**
 * A customer closes their own account (customer item 7). The account stays
 * as an empty shell named DELETED_NAME, so the orders that point at it (and
 * their GST invoices, which tax law asks us to keep) still add up; everything
 * personal around it is deleted: email, mobile, password, Google link,
 * photo, addresses, cart, wishlist, saved watches, stock alerts, the
 * newsletter subscription, gallery photos and sign-in links. Reviews stay,
 * shown as "Verified buyer". Every session ends.
 */
const DELETED_NAME = "Former customer";

// Without a password to check, a sign-in this recent proves it is the owner.
const RECENT_SIGN_IN_MINUTES = 15;

// Orders still moving: closing now would leave the courier and the team without a customer.
const OPEN_ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped"];

/** Refuses what cannot be closed: staff, and accounts with an order on its way or an open return. */
const assertClosable = async (user, { bySelf }) => {
  if (isStaff(user)) {
    throw new AppError(bySelf ? "Staff accounts cannot be closed here. Ask the store owner." : "Change this account's role to customer before closing it", 403);
  }
  const openOrder = await Order.findOne({ userId: user._id, orderStatus: { $in: OPEN_ORDER_STATUSES } }).select("orderNumber").lean();
  if (openOrder) {
    throw new AppError(
      bySelf
        ? `Order ${openOrder.orderNumber} is still on its way. You can close your account once it is delivered or cancelled.`
        : `Order ${openOrder.orderNumber} is still on its way. Close the account once it is delivered or cancelled.`,
      409
    );
  }
  const openReturn = await ReturnRequest.findOne({ userId: user._id, status: { $in: OPEN_RETURN_STATUSES } }).select("returnNumber").lean();
  if (openReturn) {
    throw new AppError(
      bySelf ? `Return ${openReturn.returnNumber} is still open. You can close your account once it is finished.` : `Return ${openReturn.returnNumber} is still open. Close the account once it is finished.`,
      409
    );
  }
};

/** Deletes everything personal and leaves the empty shell; emails the old address. */
const wipe = async (user) => {
  const before = { name: user.name, email: user.email, phone: user.phone };

  // First the account itself, so it can no longer sign in even if a later step fails.
  await User.updateOne(
    { _id: user._id },
    {
      $set: { name: DELETED_NAME, deletedAt: new Date(), isActive: false, avatar: null, whatsappUpdates: false, emailVerifiedAt: null, phoneVerifiedAt: null },
      $unset: { email: 1, phone: 1, password: 1, googleId: 1 },
      $inc: { tokenVersion: 1 },
    }
  );

  const mine = { userId: user._id };
  await Promise.all([
    Address.deleteMany(mine),
    Cart.deleteMany(mine),
    Wishlist.deleteMany(mine),
    SavedWatch.deleteMany(mine),
    GalleryPhoto.deleteMany(mine),
    AuthToken.deleteMany(mine),
    Reservation.deleteMany({ holder: `user:${user._id}` }),
    StockAlert.deleteMany(before.email ? { $or: [mine, { email: before.email }] } : mine),
    before.email ? Subscriber.deleteMany({ email: before.email }) : null,
    before.phone ? OtpCode.deleteMany({ phone: before.phone }) : null,
    // Support conversations stay for the team, without who wrote them.
    SupportRequest.updateMany(mine, { $set: { name: DELETED_NAME, email: null, phone: null } }),
    // No more WhatsApp messages to the old number.
    Order.updateMany(mine, { $set: { "whatsapp.phone": null, "whatsapp.optedInAt": null } }),
  ]);

  const keptOrders = await Order.countDocuments(mine);
  if (before.email) {
    try {
      const { storeName } = await getSettings();
      await sendEmail({ to: before.email, ...accountDeletedEmail({ storeName, name: before.name.split(" ")[0], keptOrders, url: appUrl("/") }) });
    } catch (error) {
      console.error(`[account] Could not email the closing note: ${error.message}`);
    }
  }
  return { keptOrders, closedName: before.name };
};

/** The customer closes their own account: their password, or a recent sign-in without one. */
const deleteAccount = async (userId, { password }, { issuedAt }) => {
  const user = await User.findById(userId).select("+password");
  if (!user || !user.isActive || user.deletedAt) throw new AppError("User not found", 404);
  if (isStaff(user)) await assertClosable(user, { bySelf: true });

  if (user.password) {
    if (!password || !(await user.comparePassword(password))) {
      throw new AppError("The password is not right", 400, { password: "The password is not right" });
    }
  } else if (!issuedAt || Date.now() - issuedAt.getTime() > RECENT_SIGN_IN_MINUTES * 60 * 1000) {
    throw new AppError(`For your safety, sign in again (in the last ${RECENT_SIGN_IN_MINUTES} minutes) before closing your account`, 403);
  }

  await assertClosable(user, { bySelf: true });
  const { keptOrders } = await wipe(user);
  return { keptOrders };
};

/**
 * The store owner closes a customer's account when the customer asks by
 * phone or email (privacy request): the same clean-up, without a password.
 */
const closeAccountForCustomer = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError("User not found", 404);
  if (user.deletedAt) throw new AppError("This account is already closed", 400);
  if (user.isGuest) throw new AppError("A guest checkout has no account to close", 400);
  await assertClosable(user, { bySelf: false });
  return wipe(user);
};

module.exports = { deleteAccount, closeAccountForCustomer, DELETED_NAME, RECENT_SIGN_IN_MINUTES };
