/**
 * Watch Reborn listing state in the URL (M11 Part 2). Filters take several
 * values as a comma list (?brand=titan,casio), so a shared link shows the
 * same watches. Changing a filter goes back to page 1.
 */
export const REBORN_FILTER_KEYS = [
  'condition',
  'brand',
  'price',
  'gender',
  'occasion',
  'strapMaterial',
  'strapColour',
  'discount',
  'function',
  'collection',
  'dialColour',
  'dialShape',
  'dialSize',
  'movement',
  'displayType',
  'decade',
  'grade',
  'boxAndPapers',
]

export const REBORN_SORTS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'best_selling', label: 'Best selling' },
  { value: 'top_rated', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'discount', label: 'Biggest discount' },
]

const split = (value) => (value ? value.split(',').filter(Boolean) : [])

/** URLSearchParams → { filters: { brand: ['titan'] }, search, inStock, sort, page }. */
export function readRebornParams(searchParams) {
  const filters = {}
  for (const key of REBORN_FILTER_KEYS) {
    const values = split(searchParams.get(key))
    if (values.length) filters[key] = values
  }
  return {
    filters,
    search: searchParams.get('search') || '',
    inStock: searchParams.get('inStock') === 'true',
    sort: searchParams.get('sort') || 'featured',
    page: Number(searchParams.get('page')) || 1,
  }
}

/** The API query: lists joined back into comma lists, plus the page's fixed filters. */
export function toRebornQuery({ filters, search, inStock, sort, page }, fixed = {}, limit = 24) {
  const query = { sort, page, limit }
  for (const [key, values] of Object.entries({ ...filters, ...fixed })) query[key] = [].concat(values).join(',')
  if (search) query.search = search
  if (inStock) query.inStock = 'true'
  return query
}

/** Ticks or unticks one value; `single` filters (discount) hold one value at most. */
export function toggleRebornValue(searchParams, key, value, single = false) {
  const next = new URLSearchParams(searchParams)
  const current = split(next.get(key))
  const values = current.includes(value) ? current.filter((item) => item !== value) : single ? [value] : [...current, value]
  if (values.length) next.set(key, values.join(','))
  else next.delete(key)
  next.delete('page')
  return next
}

/** Sets or clears a plain value (sort, page, inStock, search). */
export function setRebornParam(searchParams, key, value) {
  const next = new URLSearchParams(searchParams)
  if (value === null || value === undefined || value === '' || value === false) next.delete(key)
  else next.set(key, String(value))
  if (key !== 'page') next.delete('page')
  return next
}

/** Removes every filter (keeps nothing but the page's own address). */
export const clearRebornFilters = () => new URLSearchParams()
