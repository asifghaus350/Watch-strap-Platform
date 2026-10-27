import { useQueries } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { rebornApi } from '../../api/endpoints'
import { ActiveFilters, FilterDrawer, SortSelect } from '../../components/catalog/ListingToolbar'
import Icon from '../../components/common/Icon'
import Pagination from '../../components/common/Pagination'
import { Button, EmptyState, ErrorState, SectionHeading, Skeleton } from '../../components/common/ui'
import RatingStars from '../../components/product/RatingStars'
import { PromoTileCard, WatchGrid } from '../../components/reborn/WatchCard'
import WatchFilters from '../../components/reborn/WatchFilters'
import RebornHeroArt from '../../components/reborn/RebornHeroArt'
import { MAX_COMPARE, useWatchCompare } from '../../hooks/useCompare'
import { usePromoTiles, useRebornBrand, useRebornBrands, useRebornHome, useRebornWatches } from '../../hooks/useReborn'
import { useSeo } from '../../hooks/useSeo'
import { useSettings } from '../../hooks/useSettings'
import { DEFAULT_SETTINGS } from '../../config/site'
import { formatPrice } from '../../utils/format'
import { thumbnail } from '../../utils/images'
import {
  REBORN_SORTS,
  clearRebornFilters,
  readRebornParams,
  setRebornParam,
  toRebornQuery,
  toggleRebornValue,
} from '../../utils/rebornFilters'
import * as W from '../../utils/watches'

/** Watch Reborn storefront (M11 Part 2): home, listings, brand pages and compare. */

const PAGE_SIZE = 24

function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map(([label, to], index) => (
          <li key={label} className="flex items-center gap-1.5">
            {index > 0 ? <Icon name="chevronRight" className="size-3.5" /> : null}
            {to ? (
              <Link to={to} className="hover:text-ink hover:underline">
                {label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink-soft">
                {label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

const LISTINGS = {
  all: {
    title: 'All watches',
    intro: 'Every watch in Watch Reborn in one place: brand-new from the brands we are an authorised dealer for, and one-of-a-kind vintage pieces.',
    fixed: {},
    hidden: [],
    placement: 'reborn-all',
  },
  new: {
    title: 'New watches',
    intro: 'Brand-new watches from brands we are an authorised dealer for, each with the official brand warranty.',
    fixed: { condition: 'new' },
    hidden: ['condition', 'decade', 'grade', 'boxAndPapers'],
    placement: 'reborn-new',
  },
  vintage: {
    title: 'Vintage watches',
    intro: 'One of each: checked by our watchmaker, graded honestly, every flaw described and photographed.',
    fixed: { condition: 'vintage' },
    hidden: ['condition', 'discount'],
    placement: 'reborn-vintage',
  },
}

/** Chips for every ticked value, labelled from the facets. */
const chipsOf = (facets, state) => {
  const chips = []
  for (const facet of facets) {
    for (const option of facet.options.filter((item) => item.selected)) {
      chips.push({ key: `${facet.key}:${option.value}`, label: option.label })
    }
  }
  if (state.inStock) chips.push({ key: 'inStock', label: 'Available now' })
  if (state.search) chips.push({ key: 'search', label: `“${state.search}”` })
  return chips
}

/**
 * A listing: /reborn/new, /reborn/vintage, or a brand (`brand` given).
 * Filters live in the URL; counts come from the API.
 */
function Listing({ config, brand = null, crumbs, heading }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const state = readRebornParams(searchParams)

  const sorts = config.hidden.includes('discount') ? REBORN_SORTS.filter((sort) => sort.value !== 'discount') : REBORN_SORTS
  if (!sorts.some((sort) => sort.value === state.sort)) state.sort = 'featured'

  const fixed = brand ? { brand: brand.slug } : config.fixed
  const query = toRebornQuery(state, fixed, PAGE_SIZE)
  const { data, isLoading, isFetching, isError, error, refetch } = useRebornWatches(query)
  const tiles = usePromoTiles(config.placement).data || []

  const watches = data?.data || []
  const meta = data?.meta
  // Ticks come from the address, so a click shows at once, before the new counts arrive.
  const ticked = searchParams.toString()
  const facets = useMemo(() => {
    const chosen = readRebornParams(new URLSearchParams(ticked)).filters
    return (meta?.facets || []).map((facet) => ({
      ...facet,
      options: facet.options.map((option) => ({ ...option, selected: (chosen[facet.key] || []).includes(option.value) })),
    }))
  }, [meta, ticked])
  const chips = chipsOf(facets.filter((facet) => !config.hidden.includes(facet.key)), state)

  const go = (next) => setSearchParams(next)
  const toggle = (facet, value) => go(toggleRebornValue(searchParams, facet.key, value, facet.single))
  const removeChip = (key) => {
    if (key === 'inStock' || key === 'search') return go(setRebornParam(searchParams, key, null))
    const [facetKey, value] = key.split(':')
    return go(toggleRebornValue(searchParams, facetKey, value))
  }
  const clearAll = () => go(clearRebornFilters())

  const panel = (
    <WatchFilters
      facets={facets}
      total={meta?.total ?? 0}
      hidden={config.hidden}
      inStock={state.inStock}
      onToggle={toggle}
      onInStock={(checked) => go(setRebornParam(searchParams, 'inStock', checked ? 'true' : null))}
    />
  )

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs items={crumbs} />
      {heading}
      {meta ? (
        <p className="mt-2 text-sm text-muted" aria-live="polite">
          {meta.total} {meta.total === 1 ? 'watch' : 'watches'}
        </p>
      ) : null}

      <div className="mt-8 grid gap-10 lg:grid-cols-[16rem_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          {panel}
        </aside>

        <div className="min-w-0">
          <div className="mb-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm lg:hidden"
            >
              <Icon name="filter" className="size-4" />
              Filters{chips.length ? ` (${chips.length})` : ''}
            </button>
            <div className="ml-auto">
              <SortSelect value={state.sort} options={sorts} onChange={(value) => go(setRebornParam(searchParams, 'sort', value === 'featured' ? null : value))} />
            </div>
          </div>

          <ActiveFilters chips={chips} onRemove={removeChip} onClear={clearAll} />

          {isError ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : !isLoading && watches.length === 0 ? (
            <EmptyState
              title="No watches match"
              text="Try removing a filter."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {chips.length ? (
                    <Button variant="outline" onClick={clearAll}>
                      Clear filters
                    </Button>
                  ) : null}
                  <Button to="/reborn">Watch Reborn home</Button>
                </div>
              }
            />
          ) : (
            <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
              <WatchGrid watches={watches} loading={isLoading} tiles={state.page === 1 ? tiles : []} skeletonCount={9} />
            </div>
          )}

          <Pagination
            page={state.page}
            totalPages={meta?.totalPages}
            onChange={(next) => {
              go(setRebornParam(searchParams, 'page', next))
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

/** Brand tiles with how many new and vintage watches each has (home and All watches). */
function BrandTiles({ makers, compact = false }) {
  return (
    // Phones scroll the brands sideways, so the watches below are not pushed a screen down.
    <ul
      className={`-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 ${
        compact ? 'lg:grid-cols-4 xl:grid-cols-8' : 'lg:grid-cols-4'
      }`}
    >
      {makers.map((maker) => (
        <li key={maker._id} className="w-[40%] shrink-0 snap-start sm:w-auto">
          <Link to={`/reborn/brand/${maker.slug}`} className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface hover:border-ink">
            {/* The brand's tile photo (Watch brands), or its newest watch's. */}
            {maker.tileImage ? (
              <img src={thumbnail(maker.tileImage)} alt="" loading="lazy" className="h-24 w-full bg-sand object-cover" />
            ) : null}
            <span className="flex flex-1 flex-col p-4">
              {maker.logo ? (
                <img src={thumbnail(maker.logo)} alt={maker.name} className="h-6 w-auto max-w-full self-start object-contain object-left" />
              ) : (
                <span className={`font-display ${compact ? 'text-lg' : 'text-xl'}`}>{maker.name}</span>
              )}
              <span className={`mt-1 text-xs font-medium ${maker.isAuthorised ? 'text-forest' : 'text-muted'}`}>
                {maker.isAuthorised ? 'Authorised dealer' : 'Vintage only'}
              </span>
              <span className="mt-auto pt-3 text-xs text-muted">
                {[maker.counts.new ? `${maker.counts.new} new` : null, maker.counts.vintage ? `${maker.counts.vintage} vintage` : null].filter(Boolean).join(' · ')}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ListingHeading({ title, intro }) {
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      {intro ? <p className="mt-2 max-w-2xl text-ink-soft">{intro}</p> : null}
    </>
  )
}

/** /reborn/watches: every watch, new and vintage, with the brands on top. */
export function RebornAllPage() {
  const config = LISTINGS.all
  useSeo({ title: config.title, description: config.intro })
  const { data: makers = [] } = useRebornBrands()
  const heading = (
    <>
      <ListingHeading title={config.title} intro={config.intro} />
      {makers.length ? (
        <section aria-label="Shop by brand" className="mt-8">
          <h2 className="mb-3 font-sans text-sm font-semibold">Shop by brand</h2>
          <BrandTiles makers={makers} compact />
        </section>
      ) : null}
    </>
  )
  return <Listing config={config} crumbs={[['Watch Reborn', '/reborn'], [config.title]]} heading={heading} />
}

export function RebornNewPage() {
  const config = LISTINGS.new
  useSeo({ title: config.title, description: config.intro })
  return <Listing config={config} crumbs={[['Watch Reborn', '/reborn'], [config.title]]} heading={<ListingHeading title={config.title} intro={config.intro} />} />
}

export function RebornVintagePage() {
  const config = LISTINGS.vintage
  useSeo({ title: config.title, description: config.intro })
  return <Listing config={config} crumbs={[['Watch Reborn', '/reborn'], [config.title]]} heading={<ListingHeading title={config.title} intro={config.intro} />} />
}

/** /reborn/brand/:brand: every watch of one brand, new and vintage. */
export function RebornBrandPage() {
  const { brand: slug } = useParams()
  const { data: brand, isLoading, isError, error, refetch } = useRebornBrand(slug)
  const title = brand ? `${brand.name} watches` : 'Watch brand'
  useSeo({ title, description: brand?.description || `${title} at Watch Reborn.` })

  if (isLoading) {
    return (
      <div className="container-page py-10">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-4 h-4 w-96 max-w-full" />
      </div>
    )
  }
  if (isError) {
    return (
      <div className="container-page py-10">
        {error.status === 404 ? (
          <EmptyState title="Brand not found" text="We do not sell this brand, or not any more." action={<Button to="/reborn">Watch Reborn home</Button>} />
        ) : (
          <ErrorState error={error} onRetry={refetch} />
        )}
      </div>
    )
  }

  const config = { title, fixed: {}, hidden: ['brand', ...(brand.counts.vintage ? [] : ['decade', 'grade', 'boxAndPapers'])], placement: null }
  const heading = (
    <div className={brand.banner ? 'relative overflow-hidden rounded-card bg-brand p-6 sm:p-10' : ''}>
      {brand.banner ? <img src={thumbnail(brand.banner)} alt="" className="absolute inset-0 size-full object-cover opacity-30" /> : null}
      <div className="relative">
        <h1 className={`text-3xl sm:text-4xl ${brand.banner ? 'text-white' : ''}`}>{title}</h1>
        <p className={`mt-2 text-sm font-medium ${brand.banner ? 'text-white' : 'text-forest'}`}>
          {brand.isAuthorised ? 'Authorised dealer · Official brand warranty' : 'Pre-owned pieces only'}
          {brand.countryOfOrigin ? ` · ${brand.countryOfOrigin}` : ''}
        </p>
        {brand.description ? <p className={`mt-2 max-w-2xl ${brand.banner ? 'text-white/85' : 'text-ink-soft'}`}>{brand.description}</p> : null}
      </div>
    </div>
  )

  return <Listing key={slug} config={config} brand={brand} crumbs={[['Watch Reborn', '/reborn'], [brand.name]]} heading={heading} />
}

/** A brand's tile on the home: logo or name, dealer status and counts, its photo on the right. */
function BrandFeatureTiles({ makers }) {
  return (
    // Phones scroll the brands sideways (the next one peeks in) instead of a long column of cards.
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
      {makers.map((maker) => (
        <li key={maker._id} className="w-[78%] shrink-0 snap-start sm:w-auto">
          <Link
            to={`/reborn/brand/${maker.slug}`}
            className="group relative flex h-36 overflow-hidden rounded-card border border-line bg-surface shadow-sm transition hover:border-ink"
          >
            {maker.tileImage ? (
              <>
                <img src={thumbnail(maker.tileImage)} alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[45%] object-cover" />
                <span aria-hidden="true" className="absolute inset-y-0 right-0 w-[45%] bg-gradient-to-r from-surface via-surface/30 to-transparent" />
              </>
            ) : null}
            {/* The words keep to the left part, so they never sit on the photo. */}
            <span className="relative flex w-[55%] flex-col p-5">
              {maker.logo ? (
                <img src={thumbnail(maker.logo)} alt={maker.name} className="h-7 w-auto max-w-full self-start object-contain object-left" />
              ) : (
                <span className="font-display text-2xl leading-none">{maker.name}</span>
              )}
              <span className="mt-3 text-sm text-ink-soft">{maker.isAuthorised ? 'Authorised dealer' : 'Vintage only'}</span>
              <span className="mt-auto flex items-center justify-between gap-2 text-sm text-ink-soft">
                {[maker.counts.new ? `${maker.counts.new} new` : null, maker.counts.vintage ? `${maker.counts.vintage} vintage` : null].filter(Boolean).join(' · ')}
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-cognac/40 text-cognac transition group-hover:border-accent group-hover:bg-accent group-hover:text-white">
                  <Icon name="arrowRight" className="size-4" />
                </span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Words between *stars* in the admin's heading show in italic gold ("vintage ones *with a story*"). */
const accented = (title) =>
  title.split(/\*([^*]+)\*/).map((part, index) =>
    index % 2 ? (
      <em key={index} className="font-display italic text-[#e6c79c]">
        {part}
      </em>
    ) : (
      part
    )
  )

function RebornHero({ title, eyebrow, text, image }) {
  return (
    <section className="relative overflow-hidden bg-brand">
      {/* The admin's photo runs to the right edge and fades into the green behind the words. */}
      {image ? (
        <>
          <img src={image} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover lg:w-[62%]" />
          {/* Phones: the words sit over the photo, so it is dimmed. Wide screens: it fades in from its left edge. */}
          <span aria-hidden="true" className="absolute inset-0 bg-brand/75 lg:hidden" />
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-0 hidden w-[62%] bg-gradient-to-r from-brand via-brand/40 to-transparent lg:block"
          />
        </>
      ) : (
        // No photo yet: our own drawing on the right, so the green is not empty.
        <RebornHeroArt className="absolute inset-y-0 right-0 hidden h-full w-[48%] lg:block" />
      )}
      <div className="container-page relative py-14 sm:py-20 lg:py-24">
        <div className="max-w-2xl">
          {eyebrow ? (
            <p className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.2em] text-white/80">
              {eyebrow}
              <span aria-hidden="true" className="h-px w-24 bg-white/40" />
            </p>
          ) : null}
          <h1 className="mt-3 text-4xl text-white sm:text-5xl">{accented(title)}</h1>
          {text ? <p className="mt-4 max-w-xl text-white/85">{text}</p> : null}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/reborn/new" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-ink hover:bg-sand">
              Shop new watches
              <Icon name="arrowRight" className="size-4" />
            </Link>
            <Link
              to="/reborn/vintage"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-white/70 px-6 text-sm font-medium text-white hover:bg-white/10"
            >
              See vintage
              <Icon name="arrowRight" className="size-4" />
            </Link>
            <Link to="/reborn/watches" className="inline-flex h-12 items-center gap-2 px-2 text-sm font-medium text-white underline underline-offset-4 hover:text-white/80">
              All watches
              <Icon name="arrowRight" className="size-4" />
            </Link>
          </div>
        </div>
        {image ? null : <RebornHeroArt className="-mx-4 mt-8 block aspect-[5/4] w-[calc(100%+2rem)] max-w-none sm:mx-auto sm:w-full sm:max-w-lg lg:hidden" />}
      </div>
    </section>
  )
}

/** The Watch Reborn home's sections, by type (their order and words come from the admin). */
const REBORN_HOME = {
  conditions: ({ title, images = [], home }) => (
    <section aria-label={title} className="grid gap-4 sm:grid-cols-2">
      {[
        // The admin's photo, else the newest watch's.
        ['New', '/reborn/new', 'Authorised dealer · Official brand warranty', home.data?.counts.new, images[0] || home.data?.cardImages?.new],
        ['Vintage', '/reborn/vintage', 'One of each · Every flaw photographed', home.data?.counts.vintage, images[1] || home.data?.cardImages?.vintage],
      ].map(([label, to, text, count, image]) => (
        <Link
          key={to}
          to={to}
          className="group relative flex min-h-36 items-center justify-between gap-4 overflow-hidden rounded-card border border-line bg-surface p-6 hover:border-ink"
        >
          {/* The admin's photo (Homepage → Watches) on the right, fading into the card. */}
          {image ? (
            <>
              <img src={thumbnail(image)} alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[42%] object-cover" />
              <span aria-hidden="true" className="absolute inset-y-0 right-0 w-[42%] bg-gradient-to-r from-surface via-surface/30 to-transparent" />
            </>
          ) : null}
          {/* The words keep to the left part, so they never sit on the photo. */}
          <span className={`relative ${image ? 'max-w-[58%]' : ''}`}>
            <span className="block font-display text-2xl">{label}</span>
            <span className="mt-1 block text-sm text-ink-soft">{text}</span>
            <span className="mt-3 block text-sm text-muted">{home.isLoading ? '…' : `${count ?? 0} on sale`}</span>
          </span>
          <span
            className={`relative flex shrink-0 items-center justify-center transition ${
              image ? 'size-9 rounded-full bg-surface/90 text-ink shadow-sm' : 'group-hover:translate-x-1'
            }`}
          >
            <Icon name="arrowRight" className="size-5" />
          </span>
        </Link>
      ))}
    </section>
  ),
  brands: ({ title, eyebrow, text, home }) =>
    home.data?.makers?.length ? (
      <section>
        <SectionHeading large eyebrow={eyebrow} title={title} text={text} action={{ to: '/reborn/watches', label: 'All watches' }} />
        <BrandFeatureTiles makers={home.data.makers} />
      </section>
    ) : null,
  highlights: ({ title, home }) =>
    home.data?.tiles?.length ? (
      <section aria-label={title} className="grid gap-4 lg:grid-cols-2">
        {home.data.tiles.map((tile) => (
          <PromoTileCard key={tile._id} tile={tile} className="" feature />
        ))}
      </section>
    ) : null,
}

const WATCH_ROWS = {
  new_arrivals: ['newArrivals', { to: '/reborn/new?sort=newest', label: 'All new watches' }],
  best_sellers: ['bestSellers', { to: '/reborn/new?sort=best_selling', label: 'All best sellers' }],
  vintage_picks: ['vintagePicks', { to: '/reborn/vintage', label: 'All vintage' }],
}

function WatchRow({ type, title, eyebrow, text, home }) {
  const [key, action] = WATCH_ROWS[type]
  const watches = home.data?.[key]
  if (!home.isLoading && !watches?.length) return null
  return (
    <section>
      <SectionHeading eyebrow={eyebrow} title={title} text={text} action={action} />
      <WatchGrid watches={watches || []} loading={home.isLoading} skeletonCount={4} columns="md:grid-cols-3 lg:grid-cols-4" />
    </section>
  )
}

/** /reborn: the Watch Reborn home, in the sections and words chosen on admin Homepage → Watches. */
export function RebornHomePage() {
  useSeo({
    title: 'Watch Reborn: new and vintage watches',
    description: 'New watches from brands we are an authorised dealer for, and vintage pieces with an honest condition report.',
  })
  const { rebornHomeSections = DEFAULT_SETTINGS.rebornHomeSections } = useSettings()
  const home = useRebornHome()
  const visible = rebornHomeSections.filter((section) => section.isVisible && (section.type === 'hero' || REBORN_HOME[section.type] || WATCH_ROWS[section.type]))

  return (
    <div className="pb-8 sm:pb-12">
      {/* Without the hero the page still needs its one h1. */}
      {visible.some((section) => section.type === 'hero') ? null : <h1 className="sr-only">Watch Reborn</h1>}
      {home.isError ? (
        <div className="container-page pt-10">
          <ErrorState error={home.error} onRetry={home.refetch} />
        </div>
      ) : null}
      {visible.map((section) => {
        // The hero runs edge to edge; every other section sits in the page width.
        if (section.type === 'hero') return <RebornHero key="hero" {...section} />
        const Section = REBORN_HOME[section.type] || WatchRow
        return (
          <div key={section.type} className="container-page pt-12 empty:hidden sm:pt-16">
            <Section {...section} home={home} />
          </div>
        )
      })}
    </div>
  )
}

// ---- Compare ----

const distinct = (values) => [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ''))]
const dash = (value) => (value === null || value === undefined || value === '' ? '—' : value)
const listOf = (list, values) => (values?.length ? values.map((value) => W.labelOf(list, value)).join(', ') : '—')

/** One row per fact, read from a watch and its dial colours. */
const COMPARE_ROWS = [
  [
    'Price',
    (watch) => {
      const prices = watch.variants.map((variant) => variant.price)
      const [low, high] = [Math.min(...prices), Math.max(...prices)]
      return low === high ? formatPrice(low) : `${formatPrice(low)} – ${formatPrice(high)}`
    },
  ],
  ['Rating', (watch) => (watch.ratingCount ? <RatingStars value={watch.ratingAvg} count={watch.ratingCount} /> : 'No reviews yet')],
  ['Brand', (watch) => watch.maker?.name],
  [
    'Type',
    (watch) =>
      watch.condition === 'vintage'
        ? ['Vintage', watch.watch.vintage?.year || watch.watch.vintage?.decade, W.labelOf(W.VINTAGE_GRADES, watch.watch.vintage?.grade)].filter(Boolean).join(' · ')
        : 'New',
  ],
  ['Reference', (watch) => dash(watch.watch.referenceNumber)],
  ['For', (watch) => W.labelOf(W.WATCH_GENDERS, watch.watch.gender)],
  ['Movement', (watch) => W.labelOf(W.WATCH_MOVEMENTS, watch.watch.movement)],
  ['Display', (watch) => dash(W.labelOf(W.WATCH_DISPLAY_TYPES, watch.watch.displayType))],
  ['Case size', (watch) => `${watch.watch.caseSizeMm} mm${watch.watch.caseThicknessMm ? `, ${watch.watch.caseThicknessMm} mm thick` : ''}`],
  ['Case', (watch) => dash(W.labelOf(W.WATCH_CASE_MATERIALS, watch.watch.caseMaterial))],
  ['Glass', (watch) => dash(W.labelOf(W.WATCH_GLASS, watch.watch.glass))],
  ['Strap', (watch) => [W.labelOf(W.WATCH_STRAP_MATERIALS, watch.watch.strapMaterial), watch.watch.lugWidthId?.label].filter(Boolean).join(', ')],
  ['Water resistance', (watch) => (watch.watch.waterResistanceM ? `${watch.watch.waterResistanceM} m` : '—')],
  ['Functions', (watch) => listOf(W.WATCH_FUNCTIONS, watch.watch.functions)],
  ['Dial colours', (watch) => listOf(W.DIAL_COLOURS, distinct(watch.variants.map((variant) => variant.dialColour)))],
  ['Warranty', (watch) => (watch.watch.warrantyMonths ? `${watch.watch.warrantyMonths} months${watch.condition === 'new' ? ', brand warranty' : ', our warranty'}` : '—')],
  [
    'Available',
    (watch) => {
      if (watch.sold) return 'Sold'
      const inStock = watch.variants.filter((variant) => variant.stock > 0).length
      return inStock ? (watch.variants.length > 1 ? `${inStock} of ${watch.variants.length} dial colours` : 'Yes') : 'Out of stock'
    },
  ],
]

/** /reborn/compare: up to four watches side by side (browser-only list). */
export function RebornComparePage() {
  useSeo({ title: 'Compare watches', noindex: true })
  const { items, remove, clear } = useWatchCompare()
  const results = useQueries({
    queries: items.map((item) => ({
      queryKey: ['reborn', 'watch', item.slug],
      queryFn: () => rebornApi.watch(item.slug).then((envelope) => envelope.data),
      retry: false,
    })),
  })

  if (!items.length) {
    return (
      <div className="container-page py-10">
        <h1 className="mb-6 text-3xl sm:text-4xl">Compare watches</h1>
        <EmptyState
          title="Nothing to compare yet"
          text={`Tap "Compare" on up to ${MAX_COMPARE} watches to see them side by side.`}
          action={<Button to="/reborn/new">Browse watches</Button>}
        />
      </div>
    )
  }

  const failed = results.find((result) => result.isError && result.error?.status !== 404)
  const columns = items
    .map((item, index) => ({ item, result: results[index] }))
    .filter(({ result }) => !(result.isError && result.error?.status === 404))

  return (
    <div className="container-page py-10">
      <Breadcrumbs items={[['Watch Reborn', '/reborn'], ['Compare']]} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl">Compare watches</h1>
          <p className="mt-2 text-ink-soft">Up to {MAX_COMPARE} watches side by side.</p>
        </div>
        <Button variant="ghost" onClick={clear}>
          Clear all
        </Button>
      </div>

      {failed ? (
        <div className="mt-8">
          <ErrorState error={failed.error} onRetry={failed.refetch} />
        </div>
      ) : (
        <>
          {columns.length > 1 ? <p className="mt-6 text-xs text-muted sm:hidden">Swipe the table sideways to see every watch.</p> : null}
          <div className="relative mt-3 overflow-x-auto rounded-card border border-line bg-surface sm:mt-8">
            <table className="w-full min-w-[40rem] table-fixed text-sm">
              <caption className="sr-only">Watches compared</caption>
              <colgroup>
                <col className="w-32 sm:w-40" />
                {columns.map(({ item }) => (
                  <col key={item._id} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-line align-top">
                  <td className="p-4" />
                  {columns.map(({ item, result }) => (
                    <th key={item._id} scope="col" className="p-4 text-left font-normal">
                      {result.data ? (
                        <Link to={`/reborn/watch/${result.data.slug}`} className="block">
                          {result.data.images?.[0] ? (
                            <img src={thumbnail(result.data.images[0])} alt="" className="aspect-square w-full rounded-lg bg-sand object-cover" />
                          ) : (
                            <span className="block aspect-square w-full rounded-lg bg-sand" />
                          )}
                          <span className="mt-3 block font-medium text-ink hover:underline">{result.data.name}</span>
                        </Link>
                      ) : (
                        <Skeleton className="aspect-square w-full" />
                      )}
                      <button
                        type="button"
                        onClick={() => remove(item._id)}
                        className="mt-2 inline-flex items-center gap-1 text-xs text-muted underline-offset-2 hover:text-ink hover:underline"
                      >
                        <Icon name="close" className="size-3.5" />
                        Remove <span className="sr-only">{item.name}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map(([label, value]) => (
                  <tr key={label} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="p-4 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      {label}
                    </th>
                    {columns.map(({ item, result }) => (
                      <td key={item._id} className="p-4 text-ink-soft">
                        {result.data ? value(result.data) : <Skeleton className="h-4 w-2/3" />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {columns.length < MAX_COMPARE ? (
        <p className="mt-6 text-sm text-muted">
          You can add {MAX_COMPARE - columns.length} more from{' '}
          <Link to="/reborn/new" className="font-medium text-ink underline underline-offset-2">
            new watches
          </Link>{' '}
          or{' '}
          <Link to="/reborn/vintage" className="font-medium text-ink underline underline-offset-2">
            vintage
          </Link>
          .
        </p>
      ) : null}
    </div>
  )
}
