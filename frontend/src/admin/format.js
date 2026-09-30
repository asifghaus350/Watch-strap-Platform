const compact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Short amounts for chart axes: 12345600 paise → "₹1.2L". */
export const formatCompactPrice = (paise) => compact.format(paise / 100)

/** 249900 → "2499", 249950 → "2499.50": an editable rupee amount. */
export const paiseToInput = (paise) => {
  if (paise === null || paise === undefined) return ''
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2)
}

/**
 * "2,499.5" → 249950. Returns null for an empty field and NaN for text
 * that is not an amount, so forms can tell "not given" from "invalid".
 */
export const inputToPaise = (text) => {
  const clean = String(text ?? '').replace(/[₹,\s]/g, '')
  if (clean === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return Number.NaN
  return Math.round(Number(clean) * 100)
}

/** "Heritage Full-Grain Leather" → "heritage-full-grain-leather" (same rule as the API). */
export const slugify = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const indianDay =new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/** Today's date in India as "2026-09-30" (en-CA formats as YYYY-MM-DD). */
export const todayInIndia = (now = new Date()) => indianDay.format(now)

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "2026-09-30" → "30 Sept" (the date is already an Indian calendar day). */
export const formatDay = (day) => shortDay.format(new Date(`${day}T00:00:00Z`))

/** "2026-09-30" + days → "2026-10-01" */
export const shiftDay = (day, days) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
