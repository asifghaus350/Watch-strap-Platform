import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { reviewApi } from '../../api/endpoints'
import { pluralize } from '../../utils/format'
import { formatDate } from '../../utils/orders'
import Icon from '../common/Icon'
import { Button, ErrorState, Skeleton } from '../common/ui'
import RatingStars from './RatingStars'
import { thumbnail } from '../../utils/images'

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
]

function Breakdown({ summary, active, onPick }) {
  return (
    <ul className="space-y-1.5" aria-label="Ratings breakdown">
      {[5, 4, 3, 2, 1].map((stars) => {
        const count = summary.distribution[stars] ?? 0
        const percent = summary.count ? Math.round((count / summary.count) * 100) : 0
        return (
          <li key={stars}>
            <button
              type="button"
              onClick={() => onPick(active === stars ? null : stars)}
              disabled={count === 0}
              aria-pressed={active === stars}
              className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-xs disabled:cursor-default ${
                active === stars ? 'bg-sand font-medium' : 'hover:bg-sand/60 disabled:hover:bg-transparent'
              }`}
            >
              {/* The name is read from the screen-reader text; the star and number are for the eye. */}
              <span className="w-10 shrink-0 text-left">
                <span aria-hidden="true">{stars} ★</span>
                <span className="sr-only">{stars} stars:</span>
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-sand" aria-hidden="true">
                <span className="block h-full rounded-full bg-cognac" style={{ width: `${percent}%` }} />
              </span>
              {/* A space for the spoken name ("5 stars: 4 reviews"); a flex container ignores it. */}{' '}
              <span className="w-6 shrink-0 text-right text-muted">
                <span aria-hidden="true">{count}</span>
                <span className="sr-only">
                  {pluralize(count, 'review')}
                  {active === stars ? ' (showing)' : ''}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ReviewItem({ review }) {
  return (
    <li className="py-5 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <RatingStars value={review.rating} />
        {review.title ? <p className="font-medium">{review.title}</p> : null}
      </div>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{review.content}</p>
      {review.images?.length ? (
        <ul className="mt-3 flex gap-2" aria-label="Photos from the reviewer">
          {review.images.map((src, index) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noreferrer" className="block size-20 overflow-hidden rounded-lg bg-sand">
                <img src={thumbnail(src)} alt={`Photo ${index + 1} from ${review.author}`} className="size-full object-cover" loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="font-medium text-ink">{review.author}</span>
        <span className="inline-flex items-center gap-1 text-forest">
          <Icon name="check" className="size-3.5" strokeWidth={2.5} />
          Verified buyer
        </span>
        <span>· {formatDate(review.createdAt)}</span>
        {review.variantName ? <span>· {review.variantName}</span> : null}
      </p>
    </li>
  )
}

/**
 * The product's approved reviews: the rating summary, a breakdown that
 * filters by stars, and the reviews themselves, a page at a time.
 */
/** `noun` names what was bought: strap, or watch on Watch Reborn pages. */
export default function ProductReviews({ productId, noun = 'strap' }) {
  const [sort, setSort] = useState('newest')
  const [rating, setRating] = useState(null)
  const [page, setPage] = useState(1)

  const reviews = useQuery({
    queryKey: ['reviews', productId, { sort, rating, page }],
    queryFn: () => reviewApi.forProduct(productId, { sort, rating, page, limit: 5 }),
    placeholderData: keepPreviousData,
  })

  const heading = (
    <h2 id="reviews-heading" className="text-2xl">
      Customer reviews
    </h2>
  )

  if (reviews.isError) {
    return (
      <section id="reviews" aria-labelledby="reviews-heading" className="mt-16 border-t border-line pt-10">
        {heading}
        <div className="mt-6">
          <ErrorState error={reviews.error} onRetry={reviews.refetch} />
        </div>
      </section>
    )
  }

  if (reviews.isLoading) {
    return (
      <section id="reviews" aria-labelledby="reviews-heading" className="mt-16 border-t border-line pt-10">
        {heading}
        <Skeleton className="mt-6 h-40 w-full" />
      </section>
    )
  }

  const { summary, items } = reviews.data.data
  const { meta } = reviews.data

  return (
    <section id="reviews" aria-labelledby="reviews-heading" className="mt-16 scroll-mt-40 border-t border-line pt-10">
      {heading}

      {summary.count === 0 ? (
        <p className="mt-4 max-w-xl text-sm text-muted">
          No reviews yet. Bought this {noun}? Once your order is delivered you can review it from{' '}
          <span className="font-medium text-ink">My orders</span>.
        </p>
      ) : (
        <div className="mt-6 grid gap-10 lg:grid-cols-[18rem_1fr]">
          <div>
            <p className="flex items-baseline gap-2">
              <span className="font-display text-5xl">{summary.average.toFixed(1)}</span>
              <span className="text-sm text-muted">out of 5</span>
            </p>
            <RatingStars value={summary.average} className="mt-1 text-base" />
            <p className="mt-1 text-sm text-muted">Based on {pluralize(summary.count, 'verified review')}</p>
            <div className="mt-5">
              <Breakdown
                summary={summary}
                active={rating}
                onPick={(stars) => {
                  setRating(stars)
                  setPage(1)
                }}
              />
            </div>
          </div>

          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {rating ? (
                  <>
                    Showing {pluralize(meta.total, `${rating}-star review`)}{' '}
                    <button type="button" onClick={() => setRating(null)} className="font-medium text-ink underline underline-offset-2">
                      Show all
                    </button>
                  </>
                ) : (
                  pluralize(meta.total, 'review')
                )}
              </p>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted">Sort</span>
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value)
                    setPage(1)
                  }}
                  className="h-9 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
                >
                  {SORTS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <ul className={`divide-y divide-line transition-opacity ${reviews.isFetching ? 'opacity-60' : ''}`}>
              {items.map((review) => (
                <ReviewItem key={review._id} review={review} />
              ))}
            </ul>

            {meta.totalPages > 1 ? (
              <div className="mt-6 flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page <= 1}>
                  Previous
                </Button>
                <span className="text-sm text-muted">
                  Page {page} of {meta.totalPages}
                </span>
                <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= meta.totalPages}>
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}
