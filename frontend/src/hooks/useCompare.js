import { useSyncExternalStore } from 'react'

/**
 * Items picked for comparison: up to 4, kept in this browser
 * (localStorage) as { _id, slug, name }. Every component using the hook
 * sees changes at once, and other tabs on the next storage event.
 *
 * Straps and Watch Reborn watches (M11) have separate lists: a strap and a
 * watch have nothing to compare.
 */
export const MAX_COMPARE = 4

function createCompareList(key) {
  const listeners = new Set()
  let cache = null

  const read = () => {
    if (cache) return cache
    try {
      const items = JSON.parse(localStorage.getItem(key) || '[]')
      cache = Array.isArray(items) ? items.filter((item) => item && item._id && item.slug).slice(0, MAX_COMPARE) : []
    } catch {
      cache = []
    }
    return cache
  }

  const write = (items) => {
    cache = items
    try {
      localStorage.setItem(key, JSON.stringify(items))
    } catch {
      // Private mode: the list still works for this page.
    }
    listeners.forEach((listener) => listener())
  }

  const subscribe = (listener) => {
    listeners.add(listener)
    const onStorage = (event) => {
      if (event.key !== key) return
      cache = null
      listener()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  }

  const clear = () => write([])

  const reload = () => {
    cache = null
    listeners.forEach((listener) => listener())
  }

  function useList() {
    const items = useSyncExternalStore(subscribe, read, () => [])
    const has = (id) => items.some((item) => item._id === id)

    return {
      items,
      has,
      isFull: items.length >= MAX_COMPARE,
      /** Adds or removes an item; returns false when the list is already full. */
      toggle: (product) => {
        if (has(product._id)) {
          write(items.filter((item) => item._id !== product._id))
          return true
        }
        if (items.length >= MAX_COMPARE) return false
        write([...items, { _id: product._id, slug: product.slug, name: product.name }])
        return true
      },
      remove: (id) => write(items.filter((item) => item._id !== id)),
      clear,
    }
  }

  return { useList, clear, reload }
}

const straps = createCompareList('ws_compare')
const watches = createCompareList('ws_compare_watches')

/** Empties the strap list (also used by tests). */
export const clearCompare = straps.clear
/** Reads the strap list from storage again, as when another tab changed it (also used by tests). */
export const reloadCompare = straps.reload
export const useCompare = straps.useList

/** Watch Reborn's list (M11 Part 2). */
export const clearWatchCompare = watches.clear
export const reloadWatchCompare = watches.reload
export const useWatchCompare = watches.useList
