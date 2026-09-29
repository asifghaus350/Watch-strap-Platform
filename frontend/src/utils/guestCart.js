/**
 * The cart of a visitor who is not logged in: [{ variantId, quantity }]
 * kept in localStorage. It is priced by POST /cart/preview and moved into
 * the account (POST /cart/merge) when the visitor logs in.
 */
const KEY = 'ws_guest_cart'

export const readGuestCart = () => {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(items) ? items.filter((item) => item?.variantId && item.quantity > 0) : []
  } catch {
    return []
  }
}

export const writeGuestCart = (items) => {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage unavailable: the cart lasts until the page reloads.
  }
}

/** Returns a new list with `quantity` set for the variant (0 removes it). */
export const setGuestQuantity = (items, variantId, quantity) => {
  const rest = items.filter((item) => item.variantId !== variantId)
  if (quantity <= 0) return rest
  const exists = items.some((item) => item.variantId === variantId)
  return exists
    ? items.map((item) => (item.variantId === variantId ? { variantId, quantity } : item))
    : [...items, { variantId, quantity }]
}
