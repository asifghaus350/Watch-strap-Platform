import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * List state for admin tables, kept in the URL (page, sort, search and
 * filters), so a filtered list can be bookmarked, shared and survives a
 * refresh.
 *
 * Sort is stored as "field" (ascending) or "-field" (descending).
 *
 * @param {{ sort?: string }} defaults
 */
export function useListParams(defaults = {}) {
  const [searchParams, setSearchParams] = useSearchParams()

  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const rawSort = searchParams.get('sort') || defaults.sort || ''
  const sort = useMemo(
    () => (rawSort ? { key: rawSort.replace(/^-/, ''), dir: rawSort.startsWith('-') ? 'desc' : 'asc' } : null),
    [rawSort]
  )

  const get = useCallback((key) => searchParams.get(key) || '', [searchParams])

  const update = useCallback(
    (changes, { keepPage = false } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(changes)) {
            if (value === '' || value === null || value === undefined || value === false) next.delete(key)
            else next.set(key, String(value))
          }
          // Any new filter or sort starts again from the first page.
          if (!keepPage) next.delete('page')
          return next
        },
        { replace: true }
      )
    },
    [setSearchParams]
  )

  const setFilter = useCallback((key, value) => update({ [key]: value }), [update])

  const setPage = useCallback((next) => update({ page: next > 1 ? next : '' }, { keepPage: true }), [update])

  /** Clicking a column: ascending first, then descending. */
  const toggleSort = useCallback(
    (key) => {
      const next = sort?.key === key && sort.dir === 'asc' ? `-${key}` : key
      update({ sort: next === defaults.sort ? '' : next })
    },
    [sort, update, defaults.sort]
  )

  // update({ a: '1', b: '' }) changes several filters at once (and goes back to page 1).
  return { page, sort, sortParam: rawSort || undefined, get, update, setFilter, setPage, toggleSort }
}
