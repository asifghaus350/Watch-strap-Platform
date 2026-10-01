import { Badge } from '../common/ui'

const STATUS = {
  pending: { label: 'Waiting for approval', tone: 'muted' },
  approved: { label: 'Published', tone: 'new' },
  rejected: { label: 'Not published', tone: 'sale' },
  hidden: { label: 'Taken down', tone: 'sale' },
}

/** Where a customer's review stands, with the store's reason if it is not shown. */
export default function ReviewStatus({ review }) {
  const status = STATUS[review.status]
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge tone={status.tone}>{status.label}</Badge>
      {review.moderationNote && review.status !== 'approved' ? (
        <span className="text-xs text-muted">Reason: {review.moderationNote}</span>
      ) : null}
    </span>
  )
}
