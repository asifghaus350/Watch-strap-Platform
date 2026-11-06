import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import FilterPanel from '../../components/catalog/FilterPanel'
import { ActiveFilters, FilterDrawer, SortSelect } from '../../components/catalog/ListingToolbar'
import Icon from '../../components/common/Icon'
import Pagination from '../../components/common/Pagination'
import { Button, EmptyState, ErrorState } from '../../components/common/ui'
import { ProductGrid } from '../../components/product/ProductCard'
import { useCollections, useColors, useMaterials, useProducts, useStrapTypes } from '../../hooks/queries'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { countActiveFilters, readFilters, SORT_OPTIONS, updateFilters } from '../../utils/filters'

const PAGE_SIZE = 12

const FLAG_LABELS = {
  inStock: 'In stock',
  onSale: 'On sale',
  newArrival: 'New arrivals',
  bestSeller: 'Best sellers',
  featured: 'Featured',
}

/** Human labels for the active filter chips. */
function useChips(filters) {
  const { data: strapTypes = [] } = useStrapTypes()
  const { data: collections = [] } = useCollections()
  const { data: materials = [] } = useMaterials()
  const { data: colors = [] } = useColors()

  return useMemo(() => {
    // An unknown slug (old link, or while the lists load) reads as words: "leather-straps" -> "Leather Straps".
    const words = (slug) => String(slug).replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    const nameOf = (list, slug) => list.find((item) => item.slug === slug)?.name || words(slug)
    const chips = []

    if (filters.category) chips.push({ key: 'category', label: nameOf(strapTypes, filters.category) })
    if (filters.collection) chips.push({ key: 'collection', label: nameOf(collections, filters.collection) })
    if (filters.material) chips.push({ key: 'material', label: nameOf(materials, filters.material) })
    if (filters.color) chips.push({ key: 'color', label: nameOf(colors, filters.color) })
    if (filters.lugWidth) chips.push({ key: 'lugWidth', label: filters.lugWidth })
    if (filters.minPrice) chips.push({ key: 'minPrice', label: `From ₹${filters.minPrice}` })
    if (filters.maxPrice) chips.push({ key: 'maxPrice', label: `Up to ₹${filters.maxPrice}` })

    for (const [key, label] of Object.entries(FLAG_LABELS)) {
      if (filters[key]) chips.push({ key, label })
    }

    return chips
  }, [filters, strapTypes, collections, materials, colors])
}

function pageTitle(filters, chips, didYouMean) {
  if (filters.search) return `Results for “${didYouMean || filters.search}”`
  if (filters.onSale) return 'Sale'
  if (filters.newArrival) return 'New arrivals'
  if (filters.bestSeller) return 'Best sellers'
  const main = chips.find((chip) => ['category', 'material', 'lugWidth', 'collection'].includes(chip.key))
  if (main) return main.key === 'lugWidth' ? `${main.label} straps` : main.label
  return 'All straps'
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const filters = readFilters(searchParams)
  const page = Number(filters.page) || 1
  const sort = filters.sort || (filters.search ? 'relevance' : 'newest')

  const { data, isLoading, isFetching, isError, error, refetch } = useProducts({
    ...filters,
    sort,
    page,
    limit: PAGE_SIZE,
  })

  const chips = useChips(filters)
  const title = pageTitle(filters, chips, data?.meta?.didYouMean)
  useDocumentTitle(title)

  const products = data?.data || []
  const meta = data?.meta
  const activeCount = countActiveFilters(filters)

  const change = (changes) => setSearchParams(updateFilters(searchParams, changes))
  // A shared or old link can name a material or colour that no longer exists.
  const unknownFilter = isError && error.status === 404
  const clearAll = () => setSearchParams(filters.search ? { search: filters.search } : {})

  const sortOptions = filters.search
    ? [{ value: 'relevance', label: 'Best match' }, ...SORT_OPTIONS]
    : SORT_OPTIONS

  const panel = <FilterPanel filters={filters} onChange={change} />

  return (
    <div className="container-page py-10">
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        {meta ? (
          <p className="mt-2 text-sm text-muted" aria-live="polite">
            {meta.total} {meta.total === 1 ? 'strap' : 'straps'}
          </p>
        ) : null}
        {meta?.didYouMean ? (
          // Nothing matched what was typed; these are for the closest words (C39).
          <p className="mt-2 text-sm text-ink-soft">
            No straps match “{filters.search}”. Showing results for <strong>{meta.didYouMean}</strong>.{' '}
            <button type="button" onClick={() => change({ search: meta.didYouMean })} className="font-medium underline underline-offset-2">
              Search for “{meta.didYouMean}” instead
            </button>
          </p>
        ) : null}
      </div>

      <div className="grid gap-10 lg:grid-cols-[16rem_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          {panel}
        </aside>

        <div>
          <div className="mb-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm lg:hidden"
            >
              <Icon name="filter" className="size-4" />
              Filters{activeCount ? ` (${activeCount})` : ''}
            </button>
            <div className="ml-auto">
              <SortSelect value={sort} options={sortOptions} onChange={(value) => change({ sort: value })} />
            </div>
          </div>

          <ActiveFilters
            chips={chips}
            onRemove={(key) => change({ [key]: null })}
            onClear={clearAll}
          />

          {isError && !unknownFilter ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : unknownFilter || (!isLoading && products.length === 0) ? (
            <EmptyState
              title="No straps match"
              text={
                unknownFilter
                  ? `${error.message}. This link may be out of date.`
                  : 'Try removing a filter, or let Find My Strap pick straps for your watch.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {chips.length ? (
                    <Button variant="outline" onClick={clearAll}>
                      Clear filters
                    </Button>
                  ) : null}
                  <Button to="/find-my-strap" variant="accent">
                    Find my strap
                  </Button>
                </div>
              }
            />
          ) : (
            <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
              <ProductGrid
                products={products}
                loading={isLoading}
                skeletonCount={PAGE_SIZE}
                columns="md:grid-cols-3"
              />
            </div>
          )}

          <Pagination
            page={page}
            totalPages={meta?.totalPages}
            onChange={(next) => {
              change({ page: next })
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>
      </div>

      <FilterDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} resultCount={meta?.total}>
        {panel}
      </FilterDrawer>
    </div>
  )
}
