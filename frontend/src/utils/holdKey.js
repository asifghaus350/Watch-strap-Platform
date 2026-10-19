/**
 * A random key for this browser, so a guest's vintage hold at checkout
 * (M11 Part 4) is theirs; kept in localStorage (ws_hold_key).
 */
const KEY = 'ws_hold_key'

export function holdKey() {
  try {
    let key = localStorage.getItem(KEY)
    if (!key) {
      key = globalThis.crypto?.randomUUID?.() ?? `hold-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
      localStorage.setItem(KEY, key)
    }
    return key
  } catch {
    return undefined
  }
}
