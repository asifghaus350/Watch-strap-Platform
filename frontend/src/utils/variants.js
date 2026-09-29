/**
 * Helpers for choosing a variant by colour and size on the product page.
 * "Size" is the variant's optionLabel (e.g. "Small · 40–42mm" for an Apple
 * band) or, for standard straps, its lug width ("20mm").
 */

export const sizeOf = (variant) => variant.optionLabel || variant.lugWidthId?.label || null

export const colorOf = (variant) => variant.colorId || null

/** Unique options in first-seen order. */
const unique = (items, keyOf) => {
  const seen = new Map()
  for (const item of items) {
    const key = keyOf(item)
    if (key && !seen.has(key)) seen.set(key, item)
  }
  return [...seen.values()]
}

export const colorOptions = (variants) =>
  unique(variants.map(colorOf).filter(Boolean), (color) => color._id)

export const sizeOptions = (variants) => unique(variants.map(sizeOf).filter(Boolean), (size) => size)

/**
 * The variant to show first: the one requested in the URL, else the first
 * in stock, else the first.
 */
export const initialVariant = (variants, requestedId) =>
  variants.find((variant) => variant._id === requestedId) ||
  variants.find((variant) => variant.stock > 0) ||
  variants[0] ||
  null

/**
 * Picks the best variant after the customer changes one option: an exact
 * match for both options, else any variant with the newly chosen option.
 */
export const pickVariant = (variants, { colorId, size }, changed) => {
  const exact = variants.find(
    (variant) => (colorOf(variant)?._id ?? null) === (colorId ?? null) && sizeOf(variant) === size
  )
  if (exact) return exact

  if (changed === 'color') return variants.find((variant) => colorOf(variant)?._id === colorId) || null
  return variants.find((variant) => sizeOf(variant) === size) || null
}

/** Is there a variant for this colour + size pair? Used to grey out options. */
export const isAvailable = (variants, colorId, size) =>
  variants.some(
    (variant) =>
      (colorId === undefined || colorOf(variant)?._id === colorId) &&
      (size === undefined || sizeOf(variant) === size)
  )
