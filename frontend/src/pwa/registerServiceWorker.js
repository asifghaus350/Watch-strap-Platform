/**
 * Registers the service worker (public/sw.js) in production builds only:
 * during development it would cache files that Vite changes all the time.
 */
export function registerServiceWorker({ enabled = import.meta.env.PROD } = {}) {
  if (!enabled || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The store works without it; only install and the offline page are lost.
    })
  })
  return true
}
