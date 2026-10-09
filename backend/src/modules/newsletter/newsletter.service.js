const Subscriber = require("../../models/Subscriber");
const AppError = require("../../errors/AppError");
const { escapeRegex } = require("../../utils/regex");

/**
 * Adds an email to the newsletter. Asking again is harmless: a current
 * subscriber is told so, and someone who unsubscribed is signed up again.
 *
 * @returns {{ email, status: "subscribed" | "already_subscribed" | "resubscribed" }}
 */
const subscribe = async ({ email, source = "homepage" }) => {
  const existing = await Subscriber.findOne({ email });

  if (existing?.status === "subscribed") {
    return { email, status: "already_subscribed" };
  }

  if (existing) {
    existing.status = "subscribed";
    existing.source = source;
    existing.subscribedAt = new Date();
    existing.unsubscribedAt = null;
    await existing.save();
    return { email, status: "resubscribed" };
  }

  try {
    await Subscriber.create({ email, source });
  } catch (error) {
    // Two sign-ups at the same moment: the other one won, which is fine.
    if (error.code !== 11000) throw error;
    return { email, status: "already_subscribed" };
  }
  return { email, status: "subscribed" };
};

/**
 * The unsubscribe link in a newsletter email: /newsletter/unsubscribe?token=...
 * Works once or many times; an unknown token is a 404.
 */
const unsubscribe = async (token) => {
  const subscriber = await Subscriber.findOne({ unsubscribeToken: token });
  if (!subscriber) throw new AppError("This unsubscribe link is not valid", 404);
  if (subscriber.status !== "unsubscribed") {
    subscriber.status = "unsubscribed";
    subscriber.unsubscribedAt = new Date();
    await subscriber.save();
  }
  return { email: subscriber.email, status: subscriber.status };
};

/** The admin list, newest sign-ups first, with how many are subscribed. */
const listSubscribers = async ({ status, search, page = 1, limit = 20 }) => {
  const filter = {};
  if (status) filter.status = status;
  if (search) filter.email = new RegExp(escapeRegex(search.trim()), "i");

  const [items, total, subscribed] = await Promise.all([
    Subscriber.find(filter).sort({ subscribedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Subscriber.countDocuments(filter),
    Subscriber.countDocuments({ status: "subscribed" }),
  ]);
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit), subscribed } };
};

/** An admin unsubscribes someone (for example on request by phone), or signs them up again. */
const setStatus = async (subscriberId, { status }) => {
  const subscriber = await Subscriber.findById(subscriberId);
  if (!subscriber) throw new AppError("Subscriber not found", 404);
  if (subscriber.status !== status) {
    subscriber.status = status;
    if (status === "unsubscribed") subscriber.unsubscribedAt = new Date();
    else Object.assign(subscriber, { subscribedAt: new Date(), unsubscribedAt: null });
    await subscriber.save();
  }
  return subscriber.toObject();
};

module.exports = { subscribe, unsubscribe, listSubscribers, setStatus };
