import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Modal } from '../../../components/common/Modal'
import { Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import RatingStars from '../../../components/product/RatingStars'
import ReviewForm from '../../../components/reviews/ReviewForm'
import ReviewStatus from '../../../components/reviews/ReviewStatus'
import { useToast } from '../../../context/ToastContext'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useMyReviews } from '../../../hooks/useMyReviews'
import { formatDate } from '../../../utils/orders'
import { thumbnail } from '../../../utils/images'

/** The customer's reviews and whether each is published. */
export default function MyReviewsPage() {
  useDocumentTitle('My reviews')
  const { reviews, isLoading, isError, error, refetch, refresh } = useMyReviews()
  const toast = useToast()
  const [editing, setEditing] = useState(null)

  return (
    <div>
      <h2 className="text-2xl">My reviews</h2>

      <div className="mt-6">
        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : reviews.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            text="Once an order is delivered, you can review its straps from My orders."
            action={<Button to="/account/orders">My orders</Button>}
          />
        ) : (
          <ul className="space-y-4">
            {reviews.map((review) => (
              <li key={review._id} className="rounded-card border border-line bg-surface p-5">
                <div className="flex gap-4">
                  <span className="size-16 shrink-0 overflow-hidden rounded-lg bg-sand ring-1 ring-line">
                    {review.productId?.images?.[0] ? <img src={thumbnail(review.productId.images[0])} alt="" className="size-full object-cover" /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between">
                      <div>
                        {review.productId?.slug ? (
                          <Link to={`/products/${review.productId.slug}#reviews`} className="font-medium hover:underline">
                            {review.productId.name}
                          </Link>
                        ) : (
                          <p className="font-medium">{review.productId?.name ?? 'Strap'}</p>
                        )}
                        {review.variantName ? <p className="text-xs text-muted">{review.variantName}</p> : null}
                      </div>
                      <ReviewStatus review={review} />
                    </div>
                    <RatingStars value={review.rating} size="md" className="mt-2" />
                    {review.title ? <p className="mt-1 font-medium">{review.title}</p> : null}
                    <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{review.content}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span>Written {formatDate(review.createdAt)}</span>
                      <button type="button" onClick={() => setEditing(review)} className="font-medium text-ink underline underline-offset-2">
                        Edit <span className="sr-only">review of {review.productId?.name}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={Boolean(editing)} size="lg" title="Edit your review" onClose={() => setEditing(null)}>
        {editing ? (
          <ReviewForm
            orderId={editing.orderId}
            item={{
              variantId: editing.variantId,
              productName: editing.productId?.name,
              variantName: editing.variantName,
              image: editing.productId?.images?.[0],
            }}
            review={editing}
            onCancel={() => setEditing(null)}
            onSaved={(_review, message) => {
              refresh()
              toast.show(message)
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}
