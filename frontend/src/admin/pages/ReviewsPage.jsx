import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { adminReviewApi } from '../../api/endpoints'
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import RatingStars from '../../components/product/RatingStars'
import ReviewStatus from '../../components/reviews/ReviewStatus'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../utils/orders'
import { accountContact } from '../../utils/format'
import { FilterSelect, SearchInput, TextAreaField } from '../components/fields'
import { ConfirmDialog } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'
import { thumbnail } from '../../utils/images'

const TABS = [
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Published' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'all', label: 'All' },
]

/** What moderating a review means, in words, for the confirm dialog. */
const ACTIONS = {
  approved: { button: 'Publish', title: 'Publish this review?', text: 'It appears on the product page and counts in the rating.', tone: 'primary' },
  rejected: { button: 'Reject', title: 'Reject this review?', text: 'It is not published. The customer sees your reason.', tone: 'danger', reason: true },
  hidden: { button: 'Hide', title: 'Hide this review?', text: 'It leaves the product page and the rating. The customer sees your reason.', tone: 'danger', reason: true },
}

const actionsFor = (status) => (status === 'pending' ? ['approved', 'rejected'] : status === 'approved' ? ['hidden'] : ['approved'])

function ReviewCard({ review, onAction }) {
  return (
    <li className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/admin/products/${review.productId?._id}`} className="font-medium hover:underline">
            {review.productId?.name ?? 'Deleted product'}
          </Link>
          <p className="text-xs text-muted">{review.variantName}</p>
        </div>
        <ReviewStatus review={review} />
      </div>

      <RatingStars value={review.rating} className="mt-3" />
      {review.title ? <p className="mt-1 font-medium">{review.title}</p> : null}
      <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{review.content}</p>
      {review.images?.length ? (
        <ul className="mt-3 flex gap-2" aria-label="Photos">
          {review.images.map((src, index) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noreferrer" className="block size-16 overflow-hidden rounded-md bg-sand">
                <img src={thumbnail(src)} alt={`Photo ${index + 1}`} className="size-full object-cover" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
        <p className="text-xs text-muted">
          <span className="font-medium text-ink">{review.userId?.name}</span> ({accountContact(review.userId)}) ·{' '}
          {review.orderId ? (
            <Link to={`/admin/orders/${review.orderId._id}`} className="underline underline-offset-2">
              {review.orderId.orderNumber}
            </Link>
          ) : null}{' '}
          · {formatDateTime(review.createdAt)}
          {review.moderatedBy ? ` · ${review.status} by ${review.moderatedBy.name}` : ''}
        </p>
        <div className="flex gap-2">
          {actionsFor(review.status).map((status) => (
            <Button
              key={status}
              size="sm"
              variant={status === 'approved' ? 'primary' : 'outline'}
              onClick={() => onAction(review, status)}
            >
              {ACTIONS[status].button}
            </Button>
          ))}
        </div>
      </div>
    </li>
  )
}

export default function ReviewsPage() {
  useDocumentTitle('Reviews · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [acting, setActing] = useState(null) // { review, status }
  const [note, setNote] = useState('')

  const tab = list.get('status') || 'pending'
  const params = {
    status: tab === 'all' ? undefined : tab,
    rating: list.get('rating'),
    search: list.get('search'),
    page: list.page,
    limit: 20,
  }
  const reviews = useQuery({
    queryKey: ['admin', 'reviews', params],
    queryFn: () => adminReviewApi.list(params),
    placeholderData: keepPreviousData,
  })

  const confirm = async () => {
    const { review, status } = acting
    await adminReviewApi.setStatus(review._id, status, note.trim() || undefined)
    queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['reviews'] })
    queryClient.invalidateQueries({ queryKey: ['product'] })
    toast.show(`Review ${status === 'approved' ? 'published' : status}`)
  }

  const pending = reviews.data?.meta.pending
  const action = acting ? ACTIONS[acting.status] : null

  return (
    <div>
      <PageHeader title="Reviews" description="Verified reviews from customers who received their strap. Nothing appears until you publish it." />

      <div role="tablist" aria-label="Review status" className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            onClick={() => list.setFilter('status', item.value === 'pending' ? '' : item.value)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition ${
              tab === item.value ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-sand'
            }`}
          >
            {item.label}{' '}
            {item.value === 'pending' && pending !== undefined ? (
              <span className={`rounded-full px-1.5 text-xs ${tab === 'pending' ? 'bg-paper/20' : 'bg-accent text-white'}`}>{pending}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search reviews" placeholder="Product name" />
        <FilterSelect
          label="Stars"
          value={params.rating}
          onChange={(value) => list.setFilter('rating', value)}
          options={[5, 4, 3, 2, 1].map((stars) => ({ value: String(stars), label: `${stars} star${stars === 1 ? '' : 's'}` }))}
        />
      </div>

      {reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={reviews.refetch} />
      ) : reviews.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : reviews.data.data.length === 0 ? (
        <EmptyState
          title={tab === 'pending' ? 'All caught up' : 'No reviews here'}
          text={tab === 'pending' ? 'New reviews appear here after customers receive their orders.' : 'Try another tab or filter.'}
        />
      ) : (
        <>
          <ul className={`space-y-4 transition-opacity ${reviews.isFetching ? 'opacity-60' : ''}`}>
            {reviews.data.data.map((review) => (
              <ReviewCard
                key={review._id}
                review={review}
                onAction={(item, status) => {
                  setNote('')
                  setActing({ review: item, status })
                }}
              />
            ))}
          </ul>
          {reviews.data.meta.totalPages > 1 ? (
            <div className="mt-6 flex items-center gap-3 text-sm">
              <Button variant="outline" size="sm" onClick={() => list.setPage(list.page - 1)} disabled={list.page <= 1}>
                Previous
              </Button>
              <span className="text-muted">
                Page {list.page} of {reviews.data.meta.totalPages}
              </span>
              <Button variant="outline" size="sm" onClick={() => list.setPage(list.page + 1)} disabled={list.page >= reviews.data.meta.totalPages}>
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={Boolean(acting)}
        title={action?.title ?? ''}
        message={action?.text}
        confirmLabel={action?.button}
        tone={action?.tone}
        onConfirm={confirm}
        onClose={() => setActing(null)}
      >
        {action?.reason ? (
          <div className="mt-4">
            <TextAreaField
              id="moderationNote"
              label="Reason for the customer"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Reviews must be about the strap"
            />
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}
