const crypto = require("crypto");

const Counter = require("../../models/Counter");
const Order = require("../../models/Order");
const SupportRequest = require("../../models/SupportRequest");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { escapeRegex } = require("../../utils/regex");
const { datePart } = require("../orders/orderNumber");
const { appUrl, sendEmail } = require("../email/mailer");
const { supportReceivedEmail, supportReplyEmail } = require("../email/templates");
const { getSettings } = require("../settings/settings.service");

/**
 * A guest's key to their request: derived from the request id and the
 * server secret, so nothing is stored and it never changes (a new
 * JWT_SECRET makes old links stop working, like it ends every session).
 */
const accessKey = (requestId) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`support:${requestId}`).digest("hex").slice(0, 32);

const sameKey = (given, requestId) => {
  const expected = Buffer.from(accessKey(requestId));
  const sent = Buffer.from(String(given || ""));
  return sent.length === expected.length && crypto.timingSafeEqual(sent, expected);
};

/** Where the customer follows a request: My requests, or a guest's private link. */
const followPath = (request) =>
  request.userId ? `/account/support/${request._id}` : `/support/requests/${request.requestNumber}?key=${accessKey(request._id)}`;

/** Emails without ever failing the request that sends them. */
const emailQuietly = async (to, build) => {
  if (!to) return;
  try {
    const { storeName } = await getSettings();
    await sendEmail({ to, ...build(storeName) });
  } catch (error) {
    console.error(`[support] Could not email ${to}: ${error.message}`);
  }
};

const increment = (key) =>
  Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 }, $set: { lastUsedAt: new Date() } }, { upsert: true, returnDocument: "after" }).lean();

/** SR-YYMMDD-NNNN, numbered from 1 each day in Indian time. */
const nextRequestNumber = async (date = new Date()) => {
  const day = datePart(date);
  let counter;
  try {
    counter = await increment(`support-${day}`);
  } catch (error) {
    // Two first requests of the day can race to create the counter.
    if (error.code !== 11000) throw error;
    counter = await increment(`support-${day}`);
  }
  return `SR-${day}-${String(counter.seq).padStart(4, "0")}`;
};

/** What a customer sees: no staff ids, staff shown as the store's team. */
const forCustomer = (request) => ({
  _id: request._id,
  requestNumber: request.requestNumber,
  topic: request.topic,
  subject: request.subject,
  status: request.status,
  order: request.orderId?.orderNumber ? { _id: request.orderId._id, orderNumber: request.orderId.orderNumber } : null,
  createdAt: request.createdAt,
  lastMessageAt: request.lastMessageAt,
  lastMessageFrom: request.lastMessageFrom,
  messages: request.messages?.map(({ _id, from, body, createdAt }) => ({ _id, from, body, createdAt })),
});

/**
 * A new request from the contact form. A signed-in customer's name, email
 * and phone come from their account unless given; a guest must leave an
 * email or a phone number so the team can answer.
 */
const createRequest = async (userId, { name, email, phone, topic = "other", orderId, subject, message }) => {
  const user = userId ? await User.findOne({ _id: userId, isActive: true }).lean() : null;

  const contact = {
    name: name || user?.name,
    email: email || user?.email || null,
    phone: phone || user?.phone || null,
  };
  if (!contact.name) throw new AppError("Tell us your name", 400);
  if (!contact.email && !contact.phone) throw new AppError("Leave an email or a mobile number so we can reply", 400);

  if (orderId) {
    const order = user ? await Order.exists({ _id: orderId, userId: user._id }) : null;
    if (!order) throw new AppError("Choose one of your own orders", 400);
  }

  const now = new Date();
  const request = await SupportRequest.create({
    requestNumber: await nextRequestNumber(now),
    userId: user?._id ?? null,
    ...contact,
    topic,
    orderId: orderId || null,
    subject,
    messages: [{ from: "customer", authorId: user?._id ?? null, body: message, createdAt: now }],
    lastMessageAt: now,
    lastMessageFrom: "customer",
  });
  await request.populate({ path: "orderId", select: "orderNumber" });

  const path = followPath(request);
  await emailQuietly(contact.email, (storeName) =>
    supportReceivedEmail({ storeName, name: contact.name.split(" ")[0], requestNumber: request.requestNumber, subject, url: appUrl(path) })
  );
  // A guest follows the request with this private link (no account to sign in to).
  return { ...forCustomer(request.toObject()), ...(user ? {} : { followPath: path }) };
};

/** A guest's request by its number and key; a wrong key is the same 404 as a wrong number. */
const findByKey = async (requestNumber, key) => {
  const request = await SupportRequest.findOne({ requestNumber: String(requestNumber).toUpperCase(), userId: null }).populate({
    path: "orderId",
    select: "orderNumber",
  });
  if (!request || !sameKey(key, request._id)) throw new AppError("Request not found", 404);
  return request;
};

const getByKey = async (requestNumber, key) => forCustomer((await findByKey(requestNumber, key)).toObject());

/** A guest writes again through their link; a resolved request opens again. */
const replyByKey = async (requestNumber, key, { message }) => {
  const request = await findByKey(requestNumber, key);
  const now = new Date();
  request.messages.push({ from: "customer", authorId: null, body: message, createdAt: now });
  request.lastMessageAt = now;
  request.lastMessageFrom = "customer";
  if (request.status === "resolved") request.status = "open";
  await request.save();
  return forCustomer(request.toObject());
};

const listMine = async (userId) => {
  const requests = await SupportRequest.find({ userId })
    .sort({ lastMessageAt: -1 })
    .select("-messages")
    .populate({ path: "orderId", select: "orderNumber" })
    .lean();
  return requests.map(forCustomer);
};

const findMine = async (userId, requestId) => {
  const request = await SupportRequest.findOne({ _id: requestId, userId }).populate({ path: "orderId", select: "orderNumber" });
  if (!request) throw new AppError("Request not found", 404);
  return request;
};

const getMine = async (userId, requestId) => forCustomer((await findMine(userId, requestId)).toObject());

/** The customer writes again; a resolved request opens again. */
const replyAsCustomer = async (userId, requestId, { message }) => {
  const request = await findMine(userId, requestId);
  const now = new Date();
  request.messages.push({ from: "customer", authorId: userId, body: message, createdAt: now });
  request.lastMessageAt = now;
  request.lastMessageFrom = "customer";
  if (request.status === "resolved") request.status = "open";
  await request.save();
  return forCustomer(request.toObject());
};

/* ---------- Admin ---------- */

/**
 * The inbox: newest activity first. `waiting` = the customer wrote last
 * and the request is not resolved.
 */
const listRequests = async ({ status, topic, waiting, search, page = 1, limit = 20 }) => {
  const filter = {};
  if (status) filter.status = status;
  if (topic) filter.topic = topic;
  if (waiting) Object.assign(filter, { lastMessageFrom: "customer", status: { $ne: "resolved" } });
  if (search) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ requestNumber: pattern }, { name: pattern }, { email: pattern }, { phone: pattern }, { subject: pattern }];
  }

  const [items, total, open] = await Promise.all([
    SupportRequest.find(filter)
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("-messages")
      .populate({ path: "orderId", select: "orderNumber" })
      .lean(),
    SupportRequest.countDocuments(filter),
    countWaiting(),
  ]);
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit), waiting: open } };
};

const countWaiting = () => SupportRequest.countDocuments({ lastMessageFrom: "customer", status: { $ne: "resolved" } });

const getRequest = async (requestId) => {
  const request = await SupportRequest.findById(requestId)
    .populate([
      { path: "userId", select: "name email phone" },
      { path: "orderId", select: "orderNumber orderStatus total createdAt" },
      { path: "messages.authorId", select: "name role" },
    ])
    .lean();
  if (!request) throw new AppError("Request not found", 404);
  return request;
};

/** A staff reply. Moves an open request to in progress unless a status is given. */
const replyAsStaff = async (requestId, adminId, { message, status }) => {
  const request = await SupportRequest.findById(requestId);
  if (!request) throw new AppError("Request not found", 404);

  const now = new Date();
  request.messages.push({ from: "staff", authorId: adminId, body: message, createdAt: now });
  request.lastMessageAt = now;
  request.lastMessageFrom = "staff";
  request.status = status || (request.status === "open" ? "in_progress" : request.status);
  await request.save();

  // The customer hears about it by email, with the link to answer.
  await emailQuietly(request.email, (storeName) =>
    supportReplyEmail({ storeName, name: request.name.split(" ")[0], requestNumber: request.requestNumber, reply: message, url: appUrl(followPath(request)) })
  );
  return getRequest(request._id);
};

const setStatus = async (requestId, { status }) => {
  const request = await SupportRequest.findByIdAndUpdate(requestId, { status }, { returnDocument: "after" });
  if (!request) throw new AppError("Request not found", 404);
  return getRequest(request._id);
};

module.exports = {
  nextRequestNumber,
  accessKey,
  createRequest,
  getByKey,
  replyByKey,
  listMine,
  getMine,
  replyAsCustomer,
  listRequests,
  countWaiting,
  getRequest,
  replyAsStaff,
  setStatus,
};
