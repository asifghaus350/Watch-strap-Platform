import { Link, useSearchParams } from 'react-router-dom'

import { SortSelect } from '../../components/catalog/ListingToolbar'
import WatchPicker, { ChoicesError } from '../../components/compatibility/WatchPicker'
import YourWatches from '../../components/watches/YourWatches'
import Icon from '../../components/common/Icon'
import Pagination from '../../components/common/Pagination'
import { Button, EmptyState, ErrorState } from '../../components/common/ui'
import { ProductGrid } from '../../components/product/ProductCard'
import { useColors, useLugWidths, useMaterials, useStrapSearch, useWatchBrands } from '../../hooks/queries'
import { useSeo } from '../../hooks/useSeo'
import { readFilters, updateFilters } from '../../utils/filters'

const KEYS = ['brand', 'series', 'model', 'size', 'lugWidth', 'material', 'color', 'inStock', 'sort', 'page', 'by']

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
]

const PAGE_SIZE = 12

function WidthPicker({ value, onChange }) {
  const lugWidths = useLugWidths()
  const widths = lugWidths.data || []

  return (
    <section className="rounded-card border border-line bg-surface p-5">
      <h2 className="font-sans text-sm font-semibold">Your watch's lug width</h2>
      <p className="mt-1 text-sm text-muted">
        The gap between the lugs, often engraved on the case back or listed in the manual.{' '}
        <Link to="/lug-width-guide" className="font-medium text-ink underline underline-offset-4">
          How to measure it
        </Link>
      </p>
      {lugWidths.isError ? (
        <div className="mt-4">
          <ChoicesError query={lugWidths} what="lug widths" />
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {widths.map((width) => {
          const active = value === width.label
          return (
            <button
              key={width._id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? null : width.label)}
              className={`rounded-full border px-5 py-2.5 text-sm font-medium transition ${
                active ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
              }`}
            >
              {width.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Preferences({ filters, onChange }) {
  const { data: materials = [] } = useMaterials()
  const { data: colors = [] } = useColors()

  const select = (id, label, key, options) => (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <span className="sr-only">{label}</span>
      <select
        id={id}
        value={filters[key] || ''}
        onChange={(event) => onChange({ [key]: event.target.value || null })}
        className="h-10 rounded-full border border-line bg-surface pl-3 pr-8 text-sm focus:border-ink focus:outline-none"
      >
        <option value="">Any {label.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option.slug} value={option.slug}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      {select('pref-material', 'Material', 'material', materials)}
      {select('pref-color', 'Colour', 'color', colors)}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={filters.inStock === 'true'}
          onChange={(event) => onChange({ inStock: event.target.checked ? 'true' : null })}
          className="size-4 accent-cognac"
        />
        In stock only
      </label>
      <div className="ml-auto">
        <SortSelect value={filters.sort || 'newest'} options={SORTS} onChange={(sort) => onChange({ sort })} />
      </div>
    </div>
  )
}

function ResultsHeading({ resolved, total }) {
  const watch = [resolved.brand?.name, resolved.model?.name || resolved.series?.name, resolved.size?.label]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="mb-6">
      <h2 className="text-2xl">
        {total} {total === 1 ? 'strap fits' : 'straps fit'} {watch || 'your watch'}
      </h2>
      {resolved.lugWidth ? (
        <p className="mt-1 text-sm text-muted">
          Matched by {resolved.lugWidth.label} lug width
          {resolved.brand && resolved.brand.compatibilityMode === 'lugWidth' ? ` for ${resolved.brand.name}` : ''}.
        </p>
      ) : resolved.brand ? (
        <p className="mt-1 text-sm text-muted">Bands made for {resolved.brand.name}'s own strap fitting.</p>
      ) : null}
    </div>
  )
}

export default function FindMyStrapPage() {
  useSeo({ title: 'Find my strap', description: 'Pick your watch and see only the straps that fit it: by brand and model, or by lug width.' })

  const [searchParams, setSearchParams] = useSearchParams()
  const filters = readFilters(searchParams, KEYS)
  const byWidth = filters.by === 'width' || (Boolean(filters.lugWidth) && !filters.brand)
  const page = Number(filters.page) || 1

  const { data: brands = [] } = useWatchBrands()
  const brand = brands.find((b) => b.slug === filters.brand)

  const change = (changes) => setSearchParams(updateFilters(searchParams, changes), { replace: true })

  const setMode = (mode) =>
    setSearchParams(
      mode === 'width' ? { by: 'width' } : new URLSearchParams(),
      { replace: true }
    )

  // Search once there is enough to match on. Lug-width brands need at least
  // a model (the API works out the width); explicit brands match at any level.
  const ready = byWidth
    ? Boolean(filters.lugWidth)
    : Boolean(brand) && (brand.compatibilityMode === 'explicit' || Boolean(filters.model))

  const params = byWidth
    ? { lugWidth: filters.lugWidth }
    : { brand: filters.brand, series: filters.series, model: filters.model, size: filters.size }

  const search = useStrapSearch(
    {
      ...params,
      material: filters.material,
      color: filters.color,
      inStock: filters.inStock,
      sort: filters.sort,
      page,
      limit: PAGE_SIZE,
    },
    { enabled: ready }
  )

  const result = search.data?.data
  const meta = search.data?.meta
  const needsMore = search.isError && search.error.status === 400

  return (
    <div className="container-page py-10">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">Find my strap</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">Straps that fit your watch</h1>
        <p className="mt-3 text-ink-soft">Tell us your watch and we will only show straps that fit it.</p>
      </div>

      <YourWatches selection={filters} canSave={ready} />

      <div className="mt-8 inline-flex rounded-full bg-sand p-1" role="tablist" aria-label="Search by">
        {[
          ['watch', 'By watch'],
          ['width', 'By lug width'],
        ].map(([mode, label]) => {
          const active = (mode === 'width') === byWidth
          return (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => !active && setMode(mode)}
              className={`rounded-full px-5 py-2 text-sm font-medium transition ${
                active ? 'bg-ink text-paper shadow-sm' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div className="mt-6 grid gap-10 lg:grid-cols-[22rem_1fr]">
        <div>
          {byWidth ? (
            <WidthPicker value={filters.lugWidth} onChange={(lugWidth) => change({ lugWidth, by: 'width' })} />
          ) : (
            <WatchPicker selection={filters} onChange={change} />
          )}
        </div>

        <div>
          {!ready ? (
            <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-card border border-dashed border-line px-6 py-12 text-center">
              <Icon name="watch" className="size-10 text-muted" strokeWidth={1.25} />
              <p className="mt-4 font-display text-xl">
                {byWidth ? 'Choose a lug width' : brand ? 'Choose your model' : 'Start with your watch brand'}
              </p>
              <p className="mt-2 max-w-sm text-sm text-muted">
                {byWidth
                  ? 'We will show every strap made for that width.'
                  : 'Pick your watch step by step. Straps that fit appear here.'}
              </p>
            </div>
          ) : needsMore ? (
            <EmptyState title="Almost there" text={search.error.message} />
          ) : search.isError ? (
            <ErrorState error={search.error} onRetry={search.refetch} />
          ) : (
            <>
              {result ? <ResultsHeading resolved={result.resolved} total={meta.total} /> : null}
              <Preferences filters={filters} onChange={change} />

              {result && result.items.length === 0 ? (
                <EmptyState
                  title="No straps for this watch yet"
                  text={
                    result.suggestions.length
                      ? 'These nearby widths have straps in stock. Check your watch before choosing one.'
                      : 'Try removing a preference, or browse all straps.'
                  }
                  action={
                    result.suggestions.length ? (
                      <div className="flex flex-wrap justify-center gap-2">
                        {result.suggestions.map((width) => (
                          <Button
                            key={width.label}
                            variant="outline"
                            size="sm"
                            onClick={() => setSearchParams({ by: 'width', lugWidth: width.label })}
                          >
                            {width.label} · {width.productCount} straps
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <Button to="/shop" variant="outline">
                        Browse all straps
                      </Button>
                    )
                  }
                />
              ) : (
                <div className={search.isFetching && !search.isLoading ? 'opacity-60 transition-opacity' : ''}>
                  <ProductGrid
                    products={result?.items || []}
                    loading={search.isLoading}
                    skeletonCount={6}
                    columns="md:grid-cols-3"
                  />
                </div>
              )}

              <Pagination page={page} totalPages={meta?.totalPages} onChange={(next) => change({ page: next })} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
