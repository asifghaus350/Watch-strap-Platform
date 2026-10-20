import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { supportApi } from '../../../api/endpoints'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useSettings } from '../../../hooks/useSettings'
import { SUPPORT_STATUS, topicLabel } from '../../../utils/community'
import { formatDateTime } from '../../../utils/orders'
import Icon from '../../../components/common/Icon'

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
          <Icon name="plus" className="size-4" />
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

/**
 * One request: the conversation and a reply box. Used by My requests and by
 * a guest's private link (`orderLink` false: a guest has no order page).
 */
function Conversation({ data, onReply, back, orderLink = true }) {
  const { storeName } = useSettings()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (event) => {
    event.preventDefault()
    if (message.trim().length < 10) {
      setError('Write at least 10 characters')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onReply(message.trim())
      setMessage('')
    } catch (err) {
      setError(err.fieldErrors?.message || err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {back}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl">{data.subject}</h2>
          <p className="mt-1 text-sm text-muted">
            {data.requestNumber} · {topicLabel(data.topic)}
            {data.order ? (
              <>
                {' · '}
                {orderLink ? (
                  <Link to={`/account/orders/${data.order._id}`} className="underline underline-offset-2">
                    {data.order.orderNumber}
                  </Link>
                ) : (
                  data.order.orderNumber
                )}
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
            className={`max-w-[85%] rounded-card p-4 text-sm ${item.from === 'staff' ? 'border border-line bg-surface' : 'ml-auto bg-brand text-white'}`}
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

export function MyRequestPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const request = useQuery({
    queryKey: ['support', 'mine', id],
    queryFn: () => supportApi.get(id).then((envelope) => envelope.data),
  })
  useDocumentTitle(request.data ? request.data.subject : 'My request')

  if (request.isError) return <ErrorState error={request.error} onRetry={request.refetch} />
  if (request.isLoading) return <Skeleton className="h-64 w-full" />

  const reply = async (message) => {
    const { data: updated } = await supportApi.reply(id, message)
    queryClient.setQueryData(['support', 'mine', id], updated)
    queryClient.invalidateQueries({ queryKey: ['support', 'mine'], exact: true })
  }

  return (
    <Conversation
      data={request.data}
      onReply={reply}
      back={
        <Link to="/account/support" className="text-sm text-muted hover:text-ink">
          ← All requests
        </Link>
      }
    />
  )
}

/** A guest's request, opened with the private link from the contact form or an email. */
export function GuestRequestPage() {
  const { number } = useParams()
  const [params] = useSearchParams()
  const key = params.get('key') || ''
  const queryClient = useQueryClient()
  const request = useQuery({
    queryKey: ['support', 'guest', number, key],
    queryFn: () => supportApi.byKey(number, key).then((envelope) => envelope.data),
    enabled: Boolean(key),
    retry: false,
  })
  useDocumentTitle(request.data ? request.data.subject : 'Your request')

  const reply = async (message) => {
    const { data: updated } = await supportApi.replyByKey(number, key, message)
    queryClient.setQueryData(['support', 'guest', number, key], updated)
  }

  return (
    <div className="container-page max-w-3xl py-10">
      {!key || request.error?.status === 404 ? (
        <EmptyState
          title="This link does not open a request"
          text="Use the full link from our email, or send us a new message."
          action={<Button to="/contact">Contact us</Button>}
        />
      ) : request.isError ? (
        <ErrorState error={request.error} onRetry={request.refetch} />
      ) : request.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Conversation
          data={request.data}
          onReply={reply}
          orderLink={false}
          back={<p className="text-sm text-muted">Keep the link to this page to follow your request.</p>}
        />
      )}
    </div>
  )
}
