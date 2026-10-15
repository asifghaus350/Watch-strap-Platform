import { useSeo } from './useSeo'

/**
 * Sets the browser tab title ("Leather Straps · Watch Strap Co.") and the
 * page's default search details (useSeo). Pass `{ noindex: true }` for
 * pages that should stay out of search results (account, cart, checkout).
 */
export function useDocumentTitle(title, options = {}) {
  useSeo({ title, ...options })
}
