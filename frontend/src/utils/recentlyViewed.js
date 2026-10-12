/**
 * Straps this browser has looked at, newest first, kept in localStorage
 * (ids only; prices and stock are always fetched fresh). Cleared on sign-out
 * so the next person on a shared computer does not see them.
 */
const KEY = 'ws_recently_viewed'
export const MAX_RECENT = 12

export const readRecent = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(ids) ? ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}

export const rememberViewed = (productId) => {
  try {
    const ids = [productId, ...readRecent().filter((id) => id !== productId)].slice(0, MAX_RECENT)
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    // Private mode or storage full: not remembering is fine.
  }
}

export const clearRecent = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
