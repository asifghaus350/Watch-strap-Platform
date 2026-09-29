/**
 * Listing filters live in the URL (?material=suede&page=2) so results can be
 * shared, bookmarked and survive a reload. These helpers convert between
 * URLSearchParams and the API's query object.
 */

export const FILTER_KEYS = [
  'search',
  'category',
  'collection',
  'material',
  'color',
  'lugWidth',
  'minPrice',
  'maxPrice',
  'inStock',
  'onSale',
  'newArrival',
  'bestSeller',
  'featured',
  'sort',
  'page',
]

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'best_selling', label: 'Best selling' },
  { value: 'top_rated', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
]

/** URLSearchParams → plain object with only known, non-empty keys. */
export const readFilters = (searchParams, keys = FILTER_KEYS) => {
  const filters = {}
  for (const key of keys) {
    const value = searchParams.get(key)
    if (value !== null && value !== '') filters[key] = value
  }
  return filters
}

/**
 * Returns new search params with `changes` applied. A null/empty value
 * removes the key. Changing any filter resets pagination to page 1.
 */
export const updateFilters = (searchParams, changes) => {
  const next = new URLSearchParams(searchParams)

  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === undefined || value === '' || value === false) next.delete(key)
    else next.set(key, String(value))
  }

  if (!('page' in changes)) next.delete('page')

  return next
}

/** Count of active filters, not counting search, sort or page. */
export const countActiveFilters = (filters) =>
  Object.keys(filters).filter((key) => !['search', 'sort', 'page'].includes(key)).length
