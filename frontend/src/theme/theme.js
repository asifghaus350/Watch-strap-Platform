/**
 * Light or dark theme. The customer's choice ("light", "dark", or "system"
 * to follow the device) is kept in this browser; <html data-theme> holds the
 * theme in use. index.html runs the same steps inline before the first paint,
 * so a dark page never flashes white.
 */
export const THEME_KEY = 'ws_theme'
export const THEME_COLORS = { light: '#22362c', dark: '#141311' }
const CHOICES = ['light', 'dark', 'system']

const listeners = new Set()

export const readChoice = () => {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return CHOICES.includes(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

const systemTheme = () => (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

/** The theme a choice means right now. */
export const resolveTheme = (choice = readChoice()) => (choice === 'system' ? systemTheme() : choice)

/** Puts the theme on the page: data-theme and the browser bar colour. */
export const applyTheme = (theme = resolveTheme()) => {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
}

export const setChoice = (choice) => {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Private mode: the theme lasts until the page reloads.
  }
  applyTheme(resolveTheme(choice))
  listeners.forEach((listener) => listener())
}

/** For useSyncExternalStore: changes from this tab, other tabs and the device setting. */
export const subscribe = (listener) => {
  listeners.add(listener)
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const onSystem = () => {
    if (readChoice() === 'system') applyTheme()
    listener()
  }
  const onStorage = (event) => {
    if (event.key !== THEME_KEY) return
    applyTheme()
    listener()
  }
  media?.addEventListener?.('change', onSystem)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    media?.removeEventListener?.('change', onSystem)
    window.removeEventListener('storage', onStorage)
  }
}

/** Current state as one string, so React re-renders on any change. */
export const snapshot = () => `${readChoice()}:${resolveTheme()}`
