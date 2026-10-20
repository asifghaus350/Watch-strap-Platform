import { Link } from 'react-router-dom'

import { useToast } from '../../context/ToastContext'
import { MAX_COMPARE, useCompare } from '../../hooks/useCompare'
import { promotionsFor, useLivePromotions } from '../../hooks/usePromotions'
import Icon from '../common/Icon'
import WishlistHeart from '../common/WishlistHeart'
import { Badge, Skeleton } from '../common/ui'
import { formatPrice } from '../../utils/format'
import RatingStars from './RatingStars'
import { thumbnail } from '../../utils/images'

/**
 * Adds a strap to (or takes it out of) the comparison. `compact` is the
 * round icon button on cards; otherwise a text button.
 */
export function CompareToggle({ product, compact = false }) {
  const toast = useToast()
  const compare = useCompare()
  const picked = compare.has(product._id)

  const onClick = (event) => {
    event.preventDefault()
    if (!compare.toggle(product)) {
      toast.show(`You can compare up to ${MAX_COMPARE} straps. Remove one first.`, { tone: 'error' })
      return
    }
    if (!picked) toast.show(`${product.name} added to compare`, { action: { label: 'Compare', to: '/compare' } })
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={picked}
        aria-label={picked ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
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
      {picked ? 'Added to compare' : 'Compare with other straps'}
    </button>
  )
}

/**
 * Listing card. Works with both /products cards and Find My Strap cards
 * (which add matchingVariantIds; the first one is preselected on the
 * product page).
 */
/**
 * Offers aimed at this strap: chosen strap types, collections or products.
 * Offers for every strap are in the cart and on product pages instead; a
 * badge on every card would say nothing.
 */
const targetedOffers = (product, live) =>
  promotionsFor(product, live).filter(({ scope = {} }) => scope.categoryIds?.length || scope.collectionIds?.length || scope.productIds?.length)

export default function ProductCard({ product }) {
  const { data: live = [] } = useLivePromotions()
  const offers = product.categoryIds ? targetedOffers(product, live) : []
  const variant = product.matchingVariantIds?.[0]
  const href = `/products/${product.slug}${variant ? `?variant=${variant}` : ''}`

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-card bg-sand">
        {product.image ? (
          <img
            src={thumbnail(product.image)}
            alt={product.name}
            loading="lazy"
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : null}

        <div className="absolute left-3 right-14 top-3 flex flex-wrap gap-1.5">
          {product.onSale ? <Badge tone="sale">Sale</Badge> : null}
          {product.isNewArrival ? <Badge tone="new">New</Badge> : null}
          {product.isBestSeller ? <Badge>Best seller</Badge> : null}
          {offers.length ? (
            <span title={offers.map((offer) => offer.title).join(' · ')}>
              <Badge tone="info">Offer</Badge>
              <span className="sr-only">: {offers.map((offer) => offer.title).join(', ')}</span>
            </span>
          ) : null}
        </div>

        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <CompareToggle product={product} compact />
          <WishlistHeart item={product} />
        </div>

        {product.inStock === false ? (
          <div className="absolute inset-x-3 bottom-3">
            <Badge tone="muted">Out of stock</Badge>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        <h3 className="font-sans text-sm font-medium leading-snug text-ink">
          <Link to={href} className="after:absolute after:inset-0">
            {product.name}
          </Link>
        </h3>

        {product.ratingCount > 0 ? (
          <RatingStars value={product.ratingAvg} count={product.ratingCount} className="mt-1" />
        ) : null}

        <p className="mt-auto pt-2 text-sm">
          {product.variantCount > 1 || product.matchingVariantIds?.length > 1 ? (
            <span className="text-muted">From </span>
          ) : null}
          <span className={product.onSale ? 'font-semibold text-sale' : 'font-semibold'}>
            {formatPrice(product.fromPrice)}
          </span>
        </p>
      </div>
    </article>
  )
}

export function ProductCardSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-square w-full rounded-card" />
      <Skeleton className="mt-3 h-4 w-3/4" />
      <Skeleton className="mt-2 h-4 w-1/3" />
    </div>
  )
}

export function ProductGrid({ products, loading, skeletonCount = 8, columns = 'md:grid-cols-3 lg:grid-cols-4' }) {
  const gridClass = `grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 ${columns}`

  if (loading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: skeletonCount }, (_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    )
  }

  return (
    <div className={gridClass}>
      {products.map((product) => (
        <ProductCard key={product._id} product={product} />
      ))}
    </div>
  )
}
