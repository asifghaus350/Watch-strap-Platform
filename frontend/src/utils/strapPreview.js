/**
 * Helpers for the strap-on-watch preview: which texture a strap gets, the
 * shades drawn from its colour, and the watch case it is shown on.
 */

/** leather | suede | rubber | nylon | sailcloth | canvas, from the material (and product) name. */
export const textureFor = (materialName = '', productName = '') => {
  const text = `${materialName} ${productName}`.toLowerCase()
  // Most specific first: a "Field Canvas" strap made of nylon looks like canvas.
  if (/suede/.test(text)) return 'suede'
  if (/rubber|fkm|silicone/.test(text)) return 'rubber'
  if (/sailcloth/.test(text)) return 'sailcloth'
  if (/canvas/.test(text)) return 'canvas'
  if (/nylon|nato|elastic|loop/.test(text)) return 'nylon'
  return 'leather'
}

const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)))

/** #rrggbb mixed towards white (amount > 0) or black (amount < 0); amount from -1 to 1. */
export const shade = (hex, amount) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  const value = parseInt(match ? match[1] : '8a6a4f', 16)
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  const target = amount > 0 ? 255 : 0
  const mixed = channels.map((channel) => clamp(channel + (target - channel) * Math.abs(amount)))
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/** Is the colour dark (so stitching and highlights should be light)? */
export const isDark = (hex) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!match) return false
  const value = parseInt(match[1], 16)
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b < 110
}

/** Square for Apple Watch bands, round for every other watch. */
export const caseShapeFor = (product) =>
  (product?.categoryIds || []).some((category) => category?.slug === 'apple-watch-straps') ? 'square' : 'round'

/** Lug width in mm for the drawing: the variant's, or 20 mm when it has none (smartwatch bands). */
export const strapWidthMm = (variant) => {
  const value = Number(variant?.lugWidthId?.value)
  return value >= 8 && value <= 30 ? value : 20
}

export const CASE_FINISHES = {
  steel: { label: 'Steel', light: '#eef0f2', mid: '#b9bec4', dark: '#7d838a' },
  gold: { label: 'Gold', light: '#f6e2ae', mid: '#d4ad5f', dark: '#9a7433' },
  black: { label: 'Black', light: '#5a5a5a', mid: '#2e2e2e', dark: '#121212' },
}

export const DIALS = {
  black: { label: 'Black', face: '#1b1b1d', marks: '#e9e5dc' },
  white: { label: 'White', face: '#f4f1ea', marks: '#25231f' },
  blue: { label: 'Blue', face: '#1f3e6e', marks: '#eef2f8' },
}
