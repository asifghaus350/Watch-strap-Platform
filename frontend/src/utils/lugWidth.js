/**
 * Lug width guide helpers: what a measurement means, and the on-screen
 * ruler's scale (CSS pixels per millimetre), which the customer sets once
 * by matching a bank card and is kept in this browser.
 */

// The short side of a bank or ID card (ISO/IEC 7810 ID-1). It fits on a phone screen.
export const CARD_SHORT_SIDE_MM = 53.98

// CSS assumes 96 pixels per inch; real screens differ, so the ruler asks to be set.
export const DEFAULT_PX_PER_MM = 96 / 25.4
export const MIN_PX_PER_MM = 2
export const MAX_PX_PER_MM = 12

const KEY = 'ws_ruler_scale'

/** The saved scale, or null before the customer has set the ruler. */
export const readRulerScale = () => {
  try {
    const value = Number(localStorage.getItem(KEY))
    return value >= MIN_PX_PER_MM && value <= MAX_PX_PER_MM ? value : null
  } catch {
    return null
  }
}

export const saveRulerScale = (value) => {
  try {
    localStorage.setItem(KEY, String(value))
  } catch {
    // Private mode: the ruler stays set for this visit only.
  }
}

export const clearRulerScale = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing saved.
  }
}

/**
 * What a measured gap between the lugs means.
 *
 * - Within 0.3 mm of a whole number: that size.
 * - Between two sizes: most watches use even sizes, so the even one is the
 *   likely answer, but the customer should measure again.
 * - A size we do not stock: the nearest sizes we do (within 2 mm).
 *
 * @param {number} mm the measurement
 * @param {number[]} widths lug widths the store sells, in mm
 * @returns {null | { size, certain, between: [low, high] | null, stocked, smaller, larger }}
 */
export const adviseLugWidth = (mm, widths = []) => {
  if (!Number.isFinite(mm) || mm < 8 || mm > 34) return null

  const nearest = Math.round(mm)
  const certain = Math.abs(mm - nearest) <= 0.3
  const [low, high] = [Math.floor(mm), Math.ceil(mm)]
  const size = certain ? nearest : low % 2 === 0 ? low : high

  const sorted = [...widths].sort((a, b) => a - b)
  const smaller = sorted.filter((width) => width < size && size - width <= 2).pop() ?? null
  const larger = sorted.find((width) => width > size && width - size <= 2) ?? null

  return { size, certain, between: certain ? null : [low, high], stocked: sorted.includes(size), smaller, larger }
}

/** Rule of thumb from the case diameter, for customers who know only that. */
export const TYPICAL_WIDTHS = [
  { cases: 'Up to 34 mm', width: '16–18 mm' },
  { cases: '35–38 mm', width: '18 mm' },
  { cases: '39–41 mm', width: '20 mm' },
  { cases: '42–44 mm', width: '22 mm' },
  { cases: '45 mm and up', width: '22–24 mm' },
]
