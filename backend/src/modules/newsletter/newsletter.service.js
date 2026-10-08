const Subscriber = require("../../models/Subscriber");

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

module.exports = { subscribe };
