const mongoose = require("mongoose");

const Newsletter = require("../../models/Newsletter");
const Subscriber = require("../../models/Subscriber");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { appUrl, canSendEmail, sendEmail } = require("../email/mailer");
const { newsletterEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");
const { toEmailHtml, toPlainText } = require("../../utils/lightFormat");
const { formatRupees } = require("../../utils/money");

/**
 * Newsletters: written as drafts, tried out on the admin's own inbox, then
 * sent once to every subscriber. Each email carries that subscriber's own
 * unsubscribe link (and a List-Unsubscribe header, which mail apps show as
 * an "Unsubscribe" button).
 */

const pending = new Set();

/** Tests wait for background sending with this. */
const settleNewsletters = async () => {
  while (pending.size) await Promise.allSettled([...pending]);
};

const LIST_FIELDS = "subject status recipientCount sentCount failedCount sentAt sendingAt createdAt updatedAt";

const listNewsletters = async () => {
  const [items, subscribers] = await Promise.all([
    Newsletter.find().sort({ createdAt: -1, _id: -1 }).limit(100).select(LIST_FIELDS).lean(),
    Subscriber.countDocuments({ status: "subscribed" }),
  ]);
  return { items, meta: { subscribers } };
};

const findOrThrow = async (id) => {
  const newsletter = await Newsletter.findById(id);
  if (!newsletter) throw new AppError("Newsletter not found", 404);
  return newsletter;
};

const getNewsletter = async (id) => (await findOrThrow(id)).toObject();

const createNewsletter = async ({ subject, body }, adminId) =>
  (await Newsletter.create({ subject, body, createdBy: adminId })).toObject();

const updateNewsletter = async (id, { subject, body }) => {
  const newsletter = await findOrThrow(id);
  if (newsletter.status !== "draft") throw new AppError("A newsletter that was sent cannot be changed", 400);
  if (subject !== undefined) newsletter.subject = subject;
  if (body !== undefined) newsletter.body = body;
  await newsletter.save();
  return newsletter.toObject();
};

const deleteNewsletter = async (id) => {
  const deleted = await Newsletter.findOneAndDelete({ _id: id, status: "draft" });
  if (!deleted) throw new AppError("Only a draft can be deleted", 400);
  return { _id: id };
};

/** {freeShipping} and {shippingFee}, as in pages and the admin's preview. */
const fillPlaceholders = (text, settings) =>
  text.replaceAll("{freeShipping}", formatRupees(settings.freeShippingThreshold)).replaceAll("{shippingFee}", formatRupees(settings.shippingFee));

/** The email for one reader. */
const buildEmail = (newsletter, settings, unsubscribeToken) => {
  const { storeName } = settings;
  const body = fillPlaceholders(newsletter.body, settings);
  const unsubscribeUrl = unsubscribeToken
    ? appUrl(`/newsletter/unsubscribe?token=${unsubscribeToken}`)
    : appUrl("/newsletter/unsubscribe");
  return {
    ...newsletterEmail({
      storeName,
      subject: newsletter.subject,
      html: toEmailHtml(body, appUrl),
      text: toPlainText(body, appUrl),
      unsubscribeUrl,
    }),
    headers: unsubscribeToken ? { "List-Unsubscribe": `<${unsubscribeUrl}>` } : undefined,
  };
};

const requireEmail = () => {
  if (!canSendEmail()) throw new AppError("Email is not set up on this store yet (SMTP_URL).", 503);
};

/** Sends the draft to one address (the admin's own by default) to see how it looks. */
const sendTest = async (id, { email }, adminId) => {
  requireEmail();
  const newsletter = await findOrThrow(id);
  const to = email || (await User.findById(adminId).select("email").lean())?.email;
  if (!to) throw new AppError("Give an email address to send the test to", 400);
  const message = buildEmail(newsletter, await getSettings(), null);
  await sendEmail({ to, ...message, subject: `[Test] ${message.subject}` });
  return { to };
};

/**
 * Goes through the subscribers in id order, from where it stopped last time
 * (resumeAfter), and saves its place and the counts after every email. Only
 * people subscribed when sending began get it.
 */
const deliver = async (newsletterId) => {
  const newsletter = await Newsletter.findById(newsletterId).lean();
  if (!newsletter || newsletter.status !== "sending") return;
  const settings = await getSettings();

  const filter = { status: "subscribed", subscribedAt: { $lte: newsletter.sendingAt } };
  if (newsletter.resumeAfter) filter._id = { $gt: newsletter.resumeAfter };
  const cursor = Subscriber.find(filter).sort({ _id: 1 }).select("+unsubscribeToken email").cursor();

  for await (const subscriber of cursor) {
    if (mongoose.connection.readyState !== 1) return;
    let outcome;
    try {
      await sendEmail({ to: subscriber.email, ...buildEmail(newsletter, settings, subscriber.unsubscribeToken) });
      outcome = { $inc: { sentCount: 1 } };
    } catch (error) {
      outcome = { $inc: { failedCount: 1 }, $set: { lastError: String(error.message || error).slice(0, 300) } };
    }
    await Newsletter.updateOne({ _id: newsletterId }, { ...outcome, $set: { ...outcome.$set, resumeAfter: subscriber._id } });
  }

  if (mongoose.connection.readyState !== 1) return;
  await Newsletter.updateOne({ _id: newsletterId, status: "sending" }, { $set: { status: "sent", sentAt: new Date() } });
};

/** Runs the delivery in the background, once per newsletter in this process. */
const running = new Map();
const startDelivery = (newsletterId) => {
  const key = String(newsletterId);
  if (running.has(key)) return running.get(key);
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(() => deliver(newsletterId))
    .catch(async (error) => {
      console.error(`[newsletter] Sending ${key} stopped: ${error.message}`);
      if (mongoose.connection.readyState === 1) {
        await Newsletter.updateOne({ _id: newsletterId }, { $set: { lastError: String(error.message).slice(0, 300) } });
      }
    })
    .finally(() => {
      running.delete(key);
      pending.delete(job);
    });
  running.set(key, job);
  pending.add(job);
  return job;
};

/**
 * At server start: newsletters left "sending" by a restart carry on from
 * their saved place. Returns how many were picked up.
 */
const resumeNewsletters = async () => {
  if (!canSendEmail()) return 0;
  const stuck = await Newsletter.find({ status: "sending" }).select("_id").lean();
  stuck.forEach((newsletter) => startDelivery(newsletter._id));
  if (stuck.length) console.log(`[newsletter] Carrying on with ${stuck.length} newsletter(s) left sending`);
  return stuck.length;
};

/**
 * Sends the newsletter to every subscriber, once: the status moves from
 * draft to sending in one step, so a double click or two admins cannot send
 * it twice. The emails go out in the background.
 */
const sendNewsletter = async (id, adminId) => {
  requireEmail();
  const recipients = await Subscriber.countDocuments({ status: "subscribed" });
  if (!recipients) throw new AppError("There are no subscribers to send to", 400);

  const newsletter = await Newsletter.findOneAndUpdate(
    { _id: id, status: "draft" },
    { $set: { status: "sending", sendingAt: new Date(), sentBy: adminId, recipientCount: recipients } },
    { returnDocument: "after" }
  );
  if (!newsletter) {
    await findOrThrow(id);
    throw new AppError("This newsletter was already sent", 409);
  }

  startDelivery(newsletter._id);
  return newsletter.toObject();
};

module.exports = {
  settleNewsletters,
  listNewsletters,
  getNewsletter,
  createNewsletter,
  updateNewsletter,
  deleteNewsletter,
  sendTest,
  sendNewsletter,
  resumeNewsletters,
};
