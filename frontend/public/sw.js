/*
 * Service worker for the installable app (PWA).
 *
 * - API requests are never cached: prices, stock and orders are always live.
 * - Pages come from the network; offline, the customer gets /offline.html.
 * - Built files (/assets/*, hashed names) are cached on first use, so the app
 *   opens fast; fonts and app icons are kept the same way.
 *
 * Bump VERSION when this file's caching changes: the new worker then deletes
 * the old caches. Hosting must serve this file with "Cache-Control: no-cache".
 */
const VERSION = 'v1'
const SHELL_CACHE = `wsc-shell-${VERSION}`
const ASSET_CACHE = `wsc-assets-${VERSION}`
const OFFLINE_URL = '/offline.html'
const SHELL = [OFFLINE_URL, '/favicon.svg', '/icons/icon-192.png', '/manifest.webmanifest']
const MAX_ASSETS = 80
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']

/**
 * How to answer a request: 'page', 'asset', 'font', or null to leave it to
 * the browser. Pure, so it can be tested without a browser.
 */
function strategyFor({ url, method, mode, origin }) {
  if (method !== 'GET') return null
  const target = new URL(url)
  if (target.pathname.startsWith('/api/') || target.pathname.startsWith('/uploads/')) return null
  if (FONT_HOSTS.includes(target.hostname)) return 'font'
  if (target.origin !== origin) return null
  if (mode === 'navigate') return 'page'
  if (target.pathname.startsWith('/assets/') || target.pathname.startsWith('/icons/')) return 'asset'
  return null
}

/** Keeps the asset cache small: removes the oldest entries over the limit. */
async function trim(cacheName, max) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)))
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(ASSET_CACHE)
    await cache.put(request, response.clone())
    trim(ASSET_CACHE, MAX_ASSETS)
  }
  return response
}

async function networkFirstPage(request) {
  try {
    return await fetch(request)
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error()
  }
}

if (typeof self !== 'undefined' && self.registration) {
  self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)))
    self.skipWaiting()
  })

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith('wsc-') && ![SHELL_CACHE, ASSET_CACHE].includes(key)).map((key) => caches.delete(key))))
        .then(() => self.clients.claim())
    )
  })

  self.addEventListener('fetch', (event) => {
    const { request } = event
    const strategy = strategyFor({ url: request.url, method: request.method, mode: request.mode, origin: self.location.origin })
    if (strategy === 'page') event.respondWith(networkFirstPage(request))
    else if (strategy === 'asset' || strategy === 'font') event.respondWith(cacheFirst(request))
  })
}
