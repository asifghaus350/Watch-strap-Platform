import { Link } from 'react-router-dom'

import { Badge, Skeleton } from '../common/ui'
import { formatPrice } from '../../utils/format'
import RatingStars from './RatingStars'

/**
 * Listing card. Works with both /products cards and Find My Strap cards
 * (which add matchingVariantIds; the first one is preselected on the
 * product page).
 */
export default function ProductCard({ product }) {
  const variant = product.matchingVariantIds?.[0]
  const href = `/products/${product.slug}${variant ? `?variant=${variant}` : ''}`

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-card bg-sand">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : null}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.onSale ? <Badge tone="sale">Sale</Badge> : null}
          {product.isNewArrival ? <Badge tone="new">New</Badge> : null}
          {product.isBestSeller ? <Badge>Best seller</Badge> : null}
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
