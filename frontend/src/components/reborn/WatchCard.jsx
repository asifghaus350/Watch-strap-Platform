import { Link } from 'react-router-dom'

import { useToast } from '../../context/ToastContext'
import { MAX_COMPARE, useWatchCompare } from '../../hooks/useCompare'
import { formatPrice } from '../../utils/format'
import { thumbnail } from '../../utils/images'
import { DIAL_COLOURS, VINTAGE_GRADES, genderLabel, labelOf } from '../../utils/watches'
import Icon from '../common/Icon'
import WishlistHeart from '../common/WishlistHeart'
import { Badge, Skeleton } from '../common/ui'
import RatingStars from '../product/RatingStars'

/** Watch Reborn cards and grids (M11 Part 2). */

const BADGE_TONES = { sold: 'muted', reserved: 'info', out: 'muted', few: 'sale', best: 'neutral', trending: 'info', new: 'new' }
const hexOf = (value) => DIAL_COLOURS.find((colour) => colour.value === value)?.hex

/** Adds a watch to (or takes it out of) the watch comparison. */
export function WatchCompareToggle({ watch, compact = false }) {
  const toast = useToast()
  const compare = useWatchCompare()
  const picked = compare.has(watch._id)

  const onClick = (event) => {
    event.preventDefault()
    if (!compare.toggle(watch)) {
      toast.show(`You can compare up to ${MAX_COMPARE} watches. Remove one first.`, { tone: 'error' })
      return
    }
    if (!picked) toast.show(`${watch.name} added to compare`, { action: { label: 'Compare', to: '/reborn/compare' } })
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={picked}
        aria-label={picked ? `Remove ${watch.name} from compare` : `Compare ${watch.name}`}
        title={picked ? 'Remove from compare' : 'Compare'}
        className={`relative z-10 flex size-9 items-center justify-center rounded-full shadow-sm transition ${
          picked ? 'bg-ink text-paper ring-2 ring-white/80' : 'bg-surface/90 text-ink ring-1 ring-ink/10 hover:bg-surface dark:ring-white/40'
        }`}
      >
        <Icon name={picked ? 'check' : 'layers'} className="size-4" />
      </button>
    )
  }

  return (
    <button type="button" onClick={onClick} aria-pressed={picked} className="inline-flex items-center gap-2 text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline">
      <Icon name={picked ? 'check' : 'layers'} className="size-4" />
      {picked ? 'Added to compare' : 'Compare with other watches'}
    </button>
  )
}

/** "Vintage · 1978 · Very good" */
const vintageLine = (vintage) =>
  ['Vintage', vintage.year || vintage.decade, labelOf(VINTAGE_GRADES, vintage.grade)].filter(Boolean).join(' · ')

export default function WatchCard({ watch }) {
  const href = `/reborn/watch/${watch.slug}${watch.variantId ? `?variant=${watch.variantId}` : ''}`
  const dials = watch.dialColours || []

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-card bg-sand">
        {watch.image ? (
          <img
            src={thumbnail(watch.image)}
            alt={watch.name}
            loading="lazy"
            className={`size-full object-cover transition duration-500 group-hover:scale-105 ${watch.sold ? 'opacity-60 grayscale' : ''}`}
          />
        ) : null}
        {watch.badge ? (
          <div className="absolute left-3 right-14 top-3">
            <Badge tone={BADGE_TONES[watch.badge.type] || 'neutral'}>{watch.badge.label}</Badge>
          </div>
        ) : null}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <WatchCompareToggle watch={watch} compact />
          {/* A sold one-of-a-kind piece cannot come back, so it is not saved for later. */}
          {watch.sold ? null : <WishlistHeart item={watch} />}
        </div>
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        <p className="text-xs text-muted">
          {watch.maker?.name} <span aria-hidden="true">|</span> {watch.vintage ? vintageLine(watch.vintage) : genderLabel(watch.gender)}
        </p>
        <h3 className="mt-1 font-sans text-sm font-medium leading-snug text-ink">
          <Link to={href} className="after:absolute after:inset-0">
            {watch.name}
          </Link>
        </h3>

        {watch.ratingCount > 0 ? <RatingStars value={watch.ratingAvg} count={watch.ratingCount} className="mt-1" /> : null}

        {dials.length > 1 ? (
          <ul className="mt-2 flex items-center gap-1.5" aria-label={`${dials.length} dial colours`}>
            {dials.slice(0, 5).map((dial) => (
              <li key={dial} title={labelOf(DIAL_COLOURS, dial)}>
                <span className="block size-3.5 rounded-full border border-ink/15 dark:border-ink/40" style={{ backgroundColor: hexOf(dial) }} />
                <span className="sr-only">{labelOf(DIAL_COLOURS, dial)}</span>
              </li>
            ))}
            {dials.length > 5 ? <li className="text-xs text-muted">+{dials.length - 5}</li> : null}
          </ul>
        ) : null}

        <p className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2 text-sm">
          {watch.priceVaries ? <span className="text-muted">From</span> : null}
          <span className="font-semibold">{watch.sold ? <s className="text-muted">{formatPrice(watch.price)}</s> : formatPrice(watch.price)}</span>
          {watch.compareAtPrice && !watch.sold ? (
            <>
              <s className="text-xs text-muted">
                <span className="sr-only">MRP </span>
                {formatPrice(watch.compareAtPrice)}
              </s>
              <span className="text-xs font-semibold text-sale">{watch.discountPercent}% off</span>
            </>
          ) : null}
        </p>
      </div>
    </article>
  )
}

/**
 * A promotional tile: two columns wide inside a grid. `feature` (Watch
 * Reborn home) puts its photo on the right, fading into the tile's colour.
 */
export function PromoTileCard({ tile, className = 'col-span-2', feature = false }) {
  const dark = tile.tone !== 'light'
  const external = /^https:/i.test(tile.link)
  const photo = !tile.image ? null : feature ? (
    <>
      <img src={thumbnail(tile.image)} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover sm:w-3/5" loading="lazy" />
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r ${dark ? 'from-brand via-brand/85 to-brand/40 sm:via-brand/70 sm:to-transparent' : 'from-sand via-sand/85 to-sand/40 sm:via-sand/70 sm:to-transparent'}`}
      />
    </>
  ) : (
    <img src={thumbnail(tile.image)} alt="" className="absolute inset-0 size-full object-cover opacity-25" loading="lazy" />
  )
  const content = (
    <>
      {photo}
      <span className={`relative block ${feature ? 'max-w-sm' : ''}`}>
        <span className={`block font-display leading-tight ${feature ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'} ${dark ? 'text-white' : 'text-ink'}`}>{tile.title}</span>
        {tile.text ? <span className={`mt-2 block max-w-md text-sm ${dark ? 'text-white/85' : 'text-ink-soft'}`}>{tile.text}</span> : null}
        <span className={`mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${dark ? 'bg-white text-ink' : 'bg-ink text-paper'}`}>
          {tile.linkLabel || 'Shop now'}
          <Icon name="arrowRight" className="size-4" />
        </span>
      </span>
    </>
  )
  const classes = `relative flex overflow-hidden rounded-card ${feature ? 'min-h-56 items-center p-6 sm:min-h-64 sm:p-10' : 'min-h-56 items-end p-6 sm:p-8'} ${dark ? 'bg-brand' : 'bg-sand'} ${className}`

  return external ? (
    <a href={tile.link} className={classes} rel="noopener noreferrer">
      {content}
    </a>
  ) : (
    <Link to={tile.link} className={classes}>
      {content}
    </Link>
  )
}

export function WatchCardSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-square w-full rounded-card" />
      <Skeleton className="mt-3 h-3 w-1/2" />
      <Skeleton className="mt-2 h-4 w-3/4" />
      <Skeleton className="mt-2 h-4 w-1/3" />
    </div>
  )
}

/** Cards in a grid, with promo tiles placed after their `position` (first page only). */
export function WatchGrid({ watches, loading, tiles = [], skeletonCount = 8, columns = 'md:grid-cols-3' }) {
  const gridClass = `grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 ${columns}`

  if (loading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: skeletonCount }, (_, index) => (
          <WatchCardSkeleton key={index} />
        ))}
      </div>
    )
  }

  const cells = watches.map((watch) => <WatchCard key={watch._id} watch={watch} />)
  // Later tiles first, so earlier positions stay right.
  for (const tile of [...tiles].sort((a, b) => b.position - a.position)) {
    if (tile.position <= cells.length) cells.splice(tile.position, 0, <PromoTileCard key={`tile-${tile._id}`} tile={tile} />)
  }

  return <div className={gridClass}>{cells}</div>
}
