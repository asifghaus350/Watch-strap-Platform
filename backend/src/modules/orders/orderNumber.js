const Counter = require("../../models/Counter");

const indiaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "2-digit",
  month: "2-digit",
  day: "2-digit",
});

/** "260930" for 30 Sep 2026, in Indian time. */
const datePart = (date) => {
  const parts = Object.fromEntries(indiaDate.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}${parts.month}${parts.day}`;
};

const increment = (key) =>
  Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 }, $set: { lastUsedAt: new Date() } }, { upsert: true, returnDocument: "after" }).lean();

/**
 * Next order number: WS-YYMMDD-NNNN, numbered from 1 each day.
 * Numbers taken by a checkout that later failed are not reused (checkout
 * takes the number before its transaction, so a rollback cannot undo it).
 */
const nextOrderNumber = async (date = new Date()) => {
  const day = datePart(date);
  const key = `order-${day}`;

  let counter;
  try {
    counter = await increment(key);
  } catch (error) {
    // Two first-orders-of-the-day can race to create the counter.
    if (error.code !== 11000) throw error;
    counter = await increment(key);
  }

  return `WS-${day}-${String(counter.seq).padStart(4, "0")}`;
};

module.exports = { nextOrderNumber, datePart };
