import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'

import { supportApi } from '../../../api/endpoints'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useSettings } from '../../../hooks/useSettings'
import { SUPPORT_STATUS, topicLabel } from '../../../utils/community'
import { formatDateTime } from '../../../utils/orders'

function StatusBadge({ status }) {
  return <Badge tone={SUPPORT_STATUS[status].tone}>{SUPPORT_STATUS[status].label}</Badge>
}

export function MyRequestsPage() {
  useDocumentTitle('My requests')
  const requests = useQuery({ queryKey: ['support', 'mine'], queryFn: () => supportApi.mine().then((envelope) => envelope.data) })

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">My requests</h2>
        <Button to="/contact" size="sm">
          New request
        </Button>
      </div>
      <div className="mt-6">
        {requests.isError ? (
          <ErrorState error={requests.error} onRetry={requests.refetch} />
        ) : requests.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : requests.data.length === 0 ? (
          <EmptyState
            title="No requests yet"
            text="Questions about fit, an order or a return? Our team is happy to help."
            action={<Button to="/contact">Contact us</Button>}
          />
        ) : (
          <ul className="space-y-3">
            {requests.data.map((request) => (
              <li key={request._id}>
                <Link
                  to={`/account/support/${request._id}`}
                  className="block rounded-card border border-line bg-surface p-5 transition hover:border-ink"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{request.subject}</span>
                    <StatusBadge status={request.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {request.requestNumber} · {topicLabel(request.topic)}
                    {request.order ? ` · ${request.order.orderNumber}` : ''} · Updated {formatDateTime(request.lastMessageAt)}
                  </p>
                  {request.lastMessageFrom === 'staff' && request.status !== 'resolved' ? (
                    <p className="mt-2 text-xs font-medium text-cognac">New reply from our team</p>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function MyRequestPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { storeName } = useSettings()
  const request = useQuery({
    queryKey: ['support', 'mine', id],
    queryFn: () => supportApi.get(id).then((envelope) => envelope.data),
  })
  useDocumentTitle(request.data ? request.data.subject : 'My request')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (request.isError) return <ErrorState error={request.error} onRetry={request.refetch} />
  if (request.isLoading) return <Skeleton className="h-64 w-full" />
  const data = request.data

  const send = async (event) => {
    event.preventDefault()
    if (message.trim().length < 10) {
      setError('Write at least 10 characters')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data: updated } = await supportApi.reply(id, message.trim())
      queryClient.setQueryData(['support', 'mine', id], updated)
      queryClient.invalidateQueries({ queryKey: ['support', 'mine'], exact: true })
      setMessage('')
    } catch (err) {
      setError(err.fieldErrors?.message || err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Link to="/account/support" className="text-sm text-muted hover:text-ink">
        ← All requests
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl">{data.subject}</h2>
          <p className="mt-1 text-sm text-muted">
            {data.requestNumber} · {topicLabel(data.topic)}
            {data.order ? (
              <>
                {' · '}
                <Link to={`/account/orders/${data.order._id}`} className="underline underline-offset-2">
                  {data.order.orderNumber}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <StatusBadge status={data.status} />
      </div>

      <ol className="mt-6 space-y-4" aria-label="Conversation">
        {data.messages.map((item) => (
          <li
            key={item._id}
            className={`max-w-[85%] rounded-card p-4 text-sm ${item.from === 'staff' ? 'border border-line bg-surface' : 'ml-auto bg-forest text-white'}`}
          >
            <p className={`text-xs font-medium ${item.from === 'staff' ? 'text-cognac' : 'text-white/70'}`}>
              {item.from === 'staff' ? `${storeName} team` : 'You'} · {formatDateTime(item.createdAt)}
            </p>
            <p className="mt-1.5 whitespace-pre-line leading-relaxed">{item.body}</p>
          </li>
        ))}
      </ol>

      <form onSubmit={send} noValidate className="mt-8 space-y-3">
        <label htmlFor="support-reply" className="block text-sm font-medium">
          {data.status === 'resolved' ? 'Need more help? Writing again reopens this request.' : 'Write a reply'}
        </label>
        <textarea
          id="support-reply"
          rows={4}
          maxLength={3000}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value)
            if (error) setError('')
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'support-reply-error' : undefined}
          className={`w-full rounded-lg border bg-surface px-4 py-3 text-sm focus:outline-none ${error ? 'border-sale' : 'border-line focus:border-ink'}`}
        />
        {error ? (
          <p id="support-reply-error" className="text-sm text-sale">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={busy}>
          Send reply
        </Button>
      </form>
    </div>
  )
}
