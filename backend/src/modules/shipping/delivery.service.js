const AppError = require("../../errors/AppError");
const { istDateString, addDays } = require("../../utils/indiaTime");

/**
 * Delivery estimate by PIN code (M11 Part 3), from rules until a courier's
 * serviceability API is set up: orders before 2 pm (India time) leave the
 * same working day, otherwise the next; nothing leaves on a Sunday. Metro
 * PIN areas take 2 to 3 days, most of India 3 to 5, the north-east, Jammu
 * and Kashmir, Ladakh and the islands 5 to 8. Couriers do not deliver on
 * Sundays either, so those are skipped when counting.
 */

const CUT_OFF_HOUR = 14;

// PIN prefixes. Metro: Delhi 11, Mumbai 40, Pune 41, Bengaluru 56,
// Chennai 60, Kolkata 70, Hyderabad 50, Ahmedabad 38. Remote: Jammu and
// Kashmir and Ladakh 18-19, the north-east 79, Andaman and Nicobar 744,
// Lakshadweep 6825.
const METRO = ["11", "40", "41", "56", "60", "70", "50", "38"];
const REMOTE = ["18", "19", "79", "744", "6825"];

const ZONES = {
  metro: { label: "Metro", min: 2, max: 3 },
  standard: { label: "Rest of India", min: 3, max: 5 },
  remote: { label: "Remote area", min: 5, max: 8 },
};

/** An Indian PIN: six digits, not starting with 0 (9 is the army post). */
const isPin = (pin) => /^[1-8]\d{5}$/.test(String(pin));

const zoneOf = (pin) => {
  if (REMOTE.some((prefix) => pin.startsWith(prefix))) return "remote";
  if (METRO.some((prefix) => pin.startsWith(prefix))) return "metro";
  return "standard";
};

const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday

const nextWorkingDay = (day) => (weekday(day) === 0 ? addDays(day, 1) : day);

/** `count` working days (Monday to Saturday) after `day`. */
const addWorkingDays = (day, count) => {
  let current = day;
  let left = count;
  while (left > 0) {
    current = addDays(current, 1);
    if (weekday(current) !== 0) left -= 1;
  }
  return current;
};

/**
 * @param {string} pin
 * @param {Date} [now]
 * @returns {{ pin, zone, zoneLabel, dispatchOn, deliveryDays: { min, max }, deliverFrom, deliverBy }}
 */
const estimateDelivery = (pin, now = new Date()) => {
  const code = String(pin || "").trim();
  if (!isPin(code)) throw new AppError("Enter a valid 6-digit PIN code", 400);

  const today = istDateString(now);
  const hour = Number(new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(11, 13));
  const dispatchOn = nextWorkingDay(hour < CUT_OFF_HOUR ? today : addDays(today, 1));
  const zone = zoneOf(code);
  const { label, min, max } = ZONES[zone];

  return {
    pin: code,
    zone,
    zoneLabel: label,
    dispatchOn,
    deliveryDays: { min, max },
    deliverFrom: addWorkingDays(dispatchOn, min),
    deliverBy: addWorkingDays(dispatchOn, max),
  };
};

/** Statuses whose parcel is still to arrive. */
const ON_THE_WAY = ["pending", "confirmed", "processing", "shipped"];

/**
 * When an order should arrive, by the same rules: counted from the day it
 * shipped, or, before that, from now (so a slow order's date moves on
 * instead of showing a day that has passed). Null once it is delivered,
 * cancelled or returned, or without a valid PIN.
 *
 * @returns {{ from: string, by: string } | null} India days, "2026-11-17"
 */
const orderDeliveryEstimate = (order, now = new Date()) => {
  if (!ON_THE_WAY.includes(order.orderStatus)) return null;
  const pin = String(order.shippingAddress?.postalCode || "");
  if (!isPin(pin)) return null;
  const shipped = [...(order.statusHistory || [])].reverse().find((entry) => entry.status === "shipped");
  const start = order.orderStatus === "shipped" && shipped?.at ? new Date(shipped.at) : now;
  const { deliverFrom, deliverBy } = estimateDelivery(pin, start);
  return { from: deliverFrom, by: deliverBy };
};

const dayName = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "between Tue, 17 Nov and Thu, 19 Nov", or "on Tue, 17 Nov". */
const deliveryWindowText = (estimate) =>
  estimate.from === estimate.by ? `on ${dayName(estimate.by)}` : `between ${dayName(estimate.from)} and ${dayName(estimate.by)}`;

module.exports = { estimateDelivery, orderDeliveryEstimate, deliveryWindowText, isPin, zoneOf, ZONES, CUT_OFF_HOUR };
