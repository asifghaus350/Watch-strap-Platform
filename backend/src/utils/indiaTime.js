/**
 * Calendar days in Indian Standard Time (UTC+5:30, no daylight saving).
 * Sales are reported per Indian day, so an order at 1 am IST counts for
 * that day, not the previous UTC day.
 */
const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-09-30" for the Indian calendar day that `date` falls on. */
const istDateString = (date = new Date()) => new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** The instant an Indian calendar day starts: "2026-09-30" → 2026-09-29T18:30:00Z. */
const istDayStart = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS);

/** "2026-09-30" + 1 → "2026-10-01" */
const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

/** Every day from `from` to `to`, both included. */
const daysBetween = (from, to) => {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
};

const isValidDay = (value) => DATE_PATTERN.test(value) && istDateString(istDayStart(value)) === value;

module.exports = {
  TIME_ZONE,
  DAY_MS,
  istDateString,
  istDayStart,
  addDays,
  daysBetween,
  isValidDay,
};
