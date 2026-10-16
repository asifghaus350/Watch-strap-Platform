/**
 * Orders placed by guest checkout (D44) in this browser:
 * [{ id, orderNumber, token, placedAt }], newest first.
 *
 * The token opens only that order and its payment, for 30 days. With it the
 * guest can pay online, see the confirmation and cancel; after it expires,
 * or on another device, "Track order" finds the order by number and email.
 */
const KEY = 'ws_guest_orders'
const KEEP = 10

export const readGuestOrders = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter((entry) => entry?.id && entry.token) : []
  } catch {
    return []
  }
}

export const rememberGuestOrder = ({ id, orderNumber, token }) => {
  const list = [{ id, orderNumber, token, placedAt: new Date().toISOString() }, ...readGuestOrders().filter((entry) => entry.id !== id)]
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, KEEP)))
  } catch {
    // Storage unavailable: the order can still be found with "Track order".
  }
}

/** The stored token for an order, or null. */
export const guestOrderToken = (id) => readGuestOrders().find((entry) => entry.id === String(id))?.token ?? null

/** Request headers that open a guest order, when this browser placed it. */
export const guestOrderHeaders = (id) => {
  const token = guestOrderToken(id)
  return token ? { Authorization: `Bearer ${token}` } : undefined
}
