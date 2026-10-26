import { useEffect } from 'react'

import { useSettings } from './useSettings'

/**
 * What search engines and link previews read about a page (C37):
 * the title, a description, a share image, the canonical address and,
 * optionally, structured data (JSON-LD) such as a product's price.
 *
 * Every page calls it (useDocumentTitle does too), so a page without its
 * own description resets the previous page's to the store's tagline.
 */
export const DEFAULT_SHARE_IMAGE = '/og-default.png'

// Personal and private pages stay out of search results (robots.txt says so too).
const PRIVATE_PATHS = /^\/(admin|account|cart|cart-reminders|checkout|login|register|forgot-password|reset-password|verify-email|compare|newsletter|track-order|order|support)(\/|$)/

const absolute = (url) => {
  try {
    return new URL(url, window.location.origin).href
  } catch {
    return url
  }
}

/** Plain text for a description: no formatting marks, one line, at most 160 characters. */
export const toDescription = (text = '') => {
  const plain = String(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > 160 ? `${plain.slice(0, 157).replace(/\s+\S*$/, '')}…` : plain
}

const setMeta = (attribute, key, content) => {
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attribute, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

const setCanonical = (href) => {
  let link = document.head.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

/**
 * @param {{ title?: string, description?: string, image?: string, type?: string, jsonLd?: object | null, noindex?: boolean }} seo
 */
export function useSeo({ title, description, image, type = 'website', jsonLd = null, noindex = false } = {}) {
  const { storeName, tagline } = useSettings()
  const fullTitle = title ? `${title} · ${storeName}` : storeName
  const text = toDescription(description || tagline || '')
  const shareImage = absolute(image || DEFAULT_SHARE_IMAGE)
  const structured = jsonLd ? JSON.stringify(jsonLd) : ''
  const path = typeof window === 'undefined' ? '' : window.location.pathname

  useEffect(() => {
    document.title = fullTitle
    const url = `${window.location.origin}${window.location.pathname}`
    setMeta('name', 'description', text)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', text)
    setMeta('property', 'og:image', shareImage)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:type', type)
    setMeta('property', 'og:site_name', storeName)
    setMeta('name', 'twitter:card', 'summary_large_image')
    setCanonical(url)
    setMeta('name', 'robots', noindex || PRIVATE_PATHS.test(window.location.pathname) ? 'noindex, nofollow' : 'index, follow')

    let script = null
    if (structured) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.seo = 'page'
      // textContent is never parsed as HTML, so the data cannot run as a script.
      script.textContent = structured
      document.head.appendChild(script)
    }
    return () => script?.remove()
  }, [fullTitle, text, shareImage, type, structured, noindex, storeName, path])
}
