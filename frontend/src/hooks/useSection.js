import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Which half of the store the shopper is in: "straps" or "watches" (Watch
 * Reborn, M11). The header, menu and search follow it. Watch Reborn pages
 * are under /reborn; strap pages are the shop, products, Find My Strap and
 * the strap guides. Shared pages (cart, checkout, account, sign in, help…)
 * keep the section the shopper came from, remembered for this visit.
 */
const KEY = 'ws_section'

const STRAP_PATHS = /^\/($|shop|products|find-my-strap|watches|lug-width-guide|sets|compare(\/|$))/

export const sectionOf = (pathname, remembered = 'straps') => {
  if (pathname.startsWith('/reborn')) return 'watches'
  if (STRAP_PATHS.test(pathname)) return 'straps'
  return remembered === 'watches' ? 'watches' : 'straps'
}

const readRemembered = () => {
  try {
    return sessionStorage.getItem(KEY) || 'straps'
  } catch {
    return 'straps'
  }
}

export function useSection() {
  const { pathname } = useLocation()
  const section = sectionOf(pathname, readRemembered())

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, section)
    } catch {
      // Private mode: shared pages fall back to straps.
    }
  }, [section])

  return section
}

/** Each section's home, name and search wording. */
export const SECTIONS = {
  straps: { home: '/', label: 'Straps', icon: 'strap', searchLabel: 'Search straps', placeholder: 'Search leather, 20mm, Apple Watch…' },
  watches: { home: '/reborn', label: 'Watches', icon: 'watch', searchLabel: 'Search watches', placeholder: 'Search Titan, automatic, vintage…' },
}
