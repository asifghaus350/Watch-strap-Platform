import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { adminGalleryApi, adminNewsletterApi, adminSupportApi } from '../../api/endpoints'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { GALLERY_STATUS, SUPPORT_STATUS, SUPPORT_TOPICS, topicLabel } from '../../utils/community'
import { accountContact, formatPhone } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import DownloadCsvButton from '../components/DownloadCsvButton'
import { FilterSelect, SearchInput, SelectField, TextAreaField, TextField } from '../components/fields'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader, { Panel } from '../components/PageHeader'
import { BodyEditor } from './ContentAdminPages'
import { useListParams } from '../hooks/useListParams'
import { thumbnail } from '../../utils/images'

function Tabs({ label, tabs, value, onChange, count }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {tabs.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition ${
            value === item.value ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-sand'
          }`}
        >
          {item.label}
          {item.counted && count !== undefined ? (
            <span className={`rounded-full px-1.5 text-xs ${value === item.value ? 'bg-paper/20' : 'bg-accent text-white'}`}>
              {count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

function Pager({ list, meta }) {
  if (!meta || meta.totalPages <= 1) return null
  return (
    <div className="mt-6 flex items-center gap-3 text-sm">
      <Button variant="outline" size="sm" onClick={() => list.setPage(list.page - 1)} disabled={list.page <= 1}>
        Previous
      </Button>
      <span className="text-muted">
        Page {list.page} of {meta.totalPages}
      </span>
      <Button variant="outline" size="sm" onClick={() => list.setPage(list.page + 1)} disabled={list.page >= meta.totalPages}>
        Next
      </Button>
    </div>
  )
}

/* ---------------------------------------------------------------- Gallery */

const PHOTO_ACTIONS = {
  approved: { button: 'Approve', title: 'Approve this photo?', text: 'It appears in the customer gallery.', tone: 'primary' },
  rejected: {
    button: 'Reject',
    title: 'Reject this photo?',
    text: 'It stays hidden. The customer sees your reason.',
    tone: 'danger',
    reason: true,
  },
}
const photoActionsFor = (status) =>
  status === 'pending' ? ['approved', 'rejected'] : status === 'approved' ? ['rejected'] : ['approved']

export function GalleryAdminPage() {
  useDocumentTitle('Gallery · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [acting, setActing] = useState(null) // { photo, status }
  const [note, setNote] = useState('')

  const tab = list.get('status') || 'pending'
  const params = { status: tab === 'all' ? undefined : tab, page: list.page, limit: 24 }
  const photos = useQuery({
    queryKey: ['admin', 'gallery', params],
    queryFn: () => adminGalleryApi.list(params),
    placeholderData: keepPreviousData,
  })
  const action = acting ? PHOTO_ACTIONS[acting.status] : null

  const confirm = async () => {
    await adminGalleryApi.setStatus(acting.photo._id, acting.status, note.trim() || undefined)
    queryClient.invalidateQueries({ queryKey: ['admin', 'gallery'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['gallery'] })
    toast.show(acting.status === 'approved' ? 'Photo approved' : 'Photo rejected')
  }

  return (
    <div>
      <PageHeader
        title="Customer gallery"
        description="Photos customers send of their straps. Nothing appears until you approve it."
      />
      <Tabs
        label="Photo status"
        value={tab}
        count={photos.data?.meta.pending}
        onChange={(value) => list.setFilter('status', value === 'pending' ? '' : value)}
        tabs={[
          { value: 'pending', label: 'Waiting', counted: true },
          { value: 'approved', label: 'In the gallery' },
          { value: 'rejected', label: 'Rejected' },
          { value: 'all', label: 'All' },
        ]}
      />

      {photos.isError ? (
        <ErrorState error={photos.error} onRetry={photos.refetch} />
      ) : photos.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : photos.data.data.length === 0 ? (
        <EmptyState
          title={tab === 'pending' ? 'All caught up' : 'No photos here'}
          text={tab === 'pending' ? 'New photos from customers appear here.' : 'Try another tab.'}
        />
      ) : (
        <>
          <ul className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${photos.isFetching ? 'opacity-60' : ''}`}>
            {photos.data.data.map((photo) => (
              <li key={photo._id} className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
                <a href={photo.image} target="_blank" rel="noreferrer" className="block bg-sand">
                  <img src={thumbnail(photo.image)} alt={photo.caption || 'Customer photo'} className="aspect-[4/3] w-full object-cover" />
                </a>
                <div className="flex flex-1 flex-col p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-ink">{photo.caption || <span className="text-muted">No caption</span>}</p>
                    <Badge tone={GALLERY_STATUS[photo.status].tone}>
                      {photo.status === 'approved' ? 'Live' : photo.status === 'pending' ? 'Waiting' : 'Rejected'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    {photo.userId?.name} ({accountContact(photo.userId)}){photo.watchName ? ` · ${photo.watchName}` : ''}
                    {photo.productId ? (
                      <>
                        {' · '}
                        <Link to={`/admin/products/${photo.productId._id}`} className="underline underline-offset-2">
                          {photo.productId.name}
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDateTime(photo.createdAt)}
                    {photo.moderatedBy ? ` · ${photo.status} by ${photo.moderatedBy.name}` : ''}
                  </p>
                  {photo.moderationNote ? <p className="mt-1 text-xs text-sale">Reason: {photo.moderationNote}</p> : null}
                  <div className="mt-auto flex gap-2 pt-3">
                    {photoActionsFor(photo.status).map((status) => (
                      <Button
                        key={status}
                        size="sm"
                        variant={status === 'approved' ? 'primary' : 'outline'}
                        onClick={() => {
                          setNote('')
                          setActing({ photo, status })
                        }}
                      >
                        {PHOTO_ACTIONS[status].button}
                      </Button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pager list={list} meta={photos.data.meta} />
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
              id="galleryNote"
              label="Reason for the customer"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Please send a sharper photo"
            />
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}

/* ---------------------------------------------------------------- Support */

const contactOf = (request) => [request.email, request.phone ? formatPhone(request.phone) : ''].filter(Boolean).join(' · ')

const SUPPORT_COLUMNS = [
  {
    key: 'subject',
    header: 'Request',
    render: (request) => (
      <>
        <Link to={`/admin/support/${request._id}`} className="font-medium hover:underline">
          {request.subject}
        </Link>
        <span className="block text-xs text-muted">
          {request.requestNumber} · {topicLabel(request.topic)}
          {request.orderId ? ` · ${request.orderId.orderNumber}` : ''}
        </span>
      </>
    ),
  },
  {
    key: 'customer',
    header: 'From',
    render: (request) => (
      <>
        <span className="block">
          {request.name}
          {request.userId ? '' : <span className="text-xs text-muted"> (guest)</span>}
        </span>
        <span className="block text-xs text-muted">{contactOf(request)}</span>
      </>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (request) => (
      <span className="flex flex-col items-start gap-1">
        <Badge tone={SUPPORT_STATUS[request.status].tone}>{SUPPORT_STATUS[request.status].label}</Badge>
        {request.lastMessageFrom === 'customer' && request.status !== 'resolved' ? (
          <span className="text-xs font-medium text-cognac">Needs a reply</span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'lastMessageAt',
    header: 'Last message',
    render: (request) => <span className="text-sm text-ink-soft">{formatDateTime(request.lastMessageAt)}</span>,
  },
]

export function SupportInboxPage() {
  useDocumentTitle('Support · Admin')
  const navigate = useNavigate()
  const list = useListParams()
  const tab = list.get('view') || 'waiting'
  const params = {
    waiting: tab === 'waiting' ? 'true' : undefined,
    status: ['open', 'in_progress', 'resolved'].includes(tab) ? tab : undefined,
    topic: list.get('topic'),
    search: list.get('search'),
    page: list.page,
    limit: 20,
  }
  const requests = useQuery({
    queryKey: ['admin', 'support', params],
    queryFn: () => adminSupportApi.list(params),
    placeholderData: keepPreviousData,
  })

  return (
    <div>
      <PageHeader
        title="Support requests"
        description="Messages from the contact form. Customers who are signed in see your replies in My requests."
      />
      <Tabs
        label="Request view"
        value={tab}
        count={requests.data?.meta.waiting}
        onChange={(value) => list.setFilter('view', value === 'waiting' ? '' : value)}
        tabs={[
          { value: 'waiting', label: 'Needs a reply', counted: true },
          { value: 'open', label: 'Open' },
          { value: 'in_progress', label: 'In progress' },
          { value: 'resolved', label: 'Resolved' },
          { value: 'all', label: 'All' },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          value={params.search}
          onChange={(value) => list.setFilter('search', value)}
          label="Search requests"
          placeholder="Number, name, email or subject"
        />
        <FilterSelect
          label="Topic"
          value={params.topic}
          onChange={(value) => list.setFilter('topic', value)}
          options={SUPPORT_TOPICS}
        />
      </div>
      <DataTable
        caption="Support requests"
        columns={SUPPORT_COLUMNS}
        rows={requests.data?.data}
        isLoading={requests.isLoading}
        error={requests.error}
        onRetry={requests.refetch}
        meta={requests.data?.meta}
        onPageChange={list.setPage}
        onRowClick={(request) => navigate(`/admin/support/${request._id}`)}
        empty={{
          title: tab === 'waiting' ? 'All caught up' : 'No requests here',
          text: 'New messages from the contact form appear here.',
        }}
      />
    </div>
  )
}

export function SupportRequestAdminPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const toast = useToast()
  const request = useQuery({
    queryKey: ['admin', 'support', id],
    queryFn: () => adminSupportApi.get(id).then((envelope) => envelope.data),
  })
  useDocumentTitle(request.data ? `${request.data.requestNumber} · Admin` : 'Support · Admin')
  const [message, setMessage] = useState('')
  const [nextStatus, setNextStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (request.isError) return <ErrorState error={request.error} onRetry={request.refetch} />
  if (request.isLoading) return <Skeleton className="h-96 w-full" />
  const data = request.data

  const refresh = (updated) => {
    queryClient.setQueryData(['admin', 'support', id], updated)
    queryClient.invalidateQueries({ queryKey: ['admin', 'support'], exact: false, refetchType: 'none' })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
  }

  const reply = async (event) => {
    event.preventDefault()
    if (message.trim().length < 10) {
      setError('Write at least 10 characters')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data: updated } = await adminSupportApi.reply(id, {
        message: message.trim(),
        ...(nextStatus ? { status: nextStatus } : {}),
      })
      refresh(updated)
      setMessage('')
      setNextStatus('')
      toast.show('Reply sent')
    } catch (err) {
      setError(err.fieldErrors?.message || err.message)
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = async (status) => {
    try {
      const { data: updated } = await adminSupportApi.setStatus(id, status)
      refresh(updated)
      toast.show(`Marked ${SUPPORT_STATUS[status].label.toLowerCase()}`)
    } catch (err) {
      toast.show(err.message, { tone: 'error' })
    }
  }

  return (
    <div>
      <PageHeader
        back={{ to: '/admin/support', label: 'All requests' }}
        title={data.subject}
        description={`${data.requestNumber} · ${topicLabel(data.topic)} · ${formatDateTime(data.createdAt)}`}
        actions={
          <SelectField
            id="requestStatus"
            label="Status"
            value={data.status}
            onChange={(event) => changeStatus(event.target.value)}
            options={Object.entries(SUPPORT_STATUS).map(([value, { label }]) => ({ value, label }))}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0">
          <ol className="space-y-4" aria-label="Conversation">
            {data.messages.map((item) => (
              <li
                key={item._id}
                className={`max-w-[90%] rounded-card p-4 text-sm ${item.from === 'staff' ? 'ml-auto bg-brand text-white' : 'border border-line bg-surface'}`}
              >
                <p className={`text-xs font-medium ${item.from === 'staff' ? 'text-white/70' : 'text-cognac'}`}>
                  {item.from === 'staff' ? (item.authorId?.name ?? 'Staff') : data.name} · {formatDateTime(item.createdAt)}
                </p>
                <p className="mt-1.5 whitespace-pre-line leading-relaxed">{item.body}</p>
              </li>
            ))}
          </ol>

          <form onSubmit={reply} noValidate className="mt-6 space-y-3 rounded-card border border-line bg-surface p-4">
            <TextAreaField
              id="staffReply"
              label="Reply"
              rows={4}
              maxLength={3000}
              value={message}
              error={error}
              onChange={(event) => {
                setMessage(event.target.value)
                if (error) setError('')
              }}
              hint={
                data.userId
                  ? 'The customer sees this in My requests.'
                  : 'A guest cannot sign in to read replies. Also send this by email or phone (emails are not sent yet).'
              }
            />
            <div className="flex flex-wrap items-end gap-3">
              <SelectField
                id="replyStatus"
                label="Then mark as"
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value)}
                options={[
                  { value: '', label: data.status === 'open' ? 'In progress (default)' : 'Keep the status' },
                  { value: 'in_progress', label: 'In progress' },
                  { value: 'resolved', label: 'Resolved' },
                ]}
              />
              <Button type="submit" loading={busy}>
                Send reply
              </Button>
            </div>
          </form>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <p className="font-medium">
              {data.userId ? (
                <Link to={`/admin/customers/${data.userId._id}`} className="hover:underline">
                  {data.name}
                </Link>
              ) : (
                <>
                  {data.name} <span className="text-xs font-normal text-muted">(guest)</span>
                </>
              )}
            </p>
            {data.email ? (
              <a
                href={`mailto:${data.email}`}
                className="block break-all text-sm text-ink-soft underline-offset-2 hover:underline"
              >
                {data.email}
              </a>
            ) : null}
            {data.phone ? (
              <a href={`tel:+91${data.phone}`} className="block text-sm text-ink-soft underline-offset-2 hover:underline">
                {formatPhone(data.phone)}
              </a>
            ) : null}
          </Panel>
          {data.orderId ? (
            <Panel title="Order">
              <Link to={`/admin/orders/${data.orderId._id}`} className="font-medium hover:underline">
                {data.orderId.orderNumber}
              </Link>
              <p className="mt-1 text-sm capitalize text-ink-soft">{data.orderId.orderStatus}</p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- Newsletter */

const NEWSLETTER_STATUS = {
  draft: { label: 'Draft', tone: 'muted' },
  sending: { label: 'Sending…', tone: 'info' },
  sent: { label: 'Sent', tone: 'new' },
}

/** Write a newsletter, try it on your own inbox, then send it to every subscriber once. */
function NewsletterEditor({ newsletter, subscribers, onClose, onChanged }) {
  const toast = useToast()
  const [values, setValues] = useState({ subject: newsletter?.subject ?? '', body: newsletter?.body ?? '' })
  const [savedId, setSavedId] = useState(newsletter?._id ?? null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(null) // 'save' | 'test' | 'send'
  const [confirming, setConfirming] = useState(false)
  const readOnly = newsletter && newsletter.status !== 'draft'

  /** Saves the draft first, so a test or a send always uses what is on screen. */
  const save = async () => {
    const payload = { subject: values.subject.trim(), body: values.body }
    const { data } = savedId ? await adminNewsletterApi.updateCampaign(savedId, payload) : await adminNewsletterApi.createCampaign(payload)
    setSavedId(data._id)
    onChanged()
    return data._id
  }

  const run = async (kind, action) => {
    setBusy(kind)
    setErrors({})
    setFormError('')
    try {
      await action()
    } catch (err) {
      setErrors(err.fieldErrors || {})
      if (!Object.keys(err.fieldErrors || {}).length) setFormError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}
      <TextField
        id="newsletter-subject"
        label="Subject"
        maxLength={120}
        value={values.subject}
        onChange={(event) => setValues({ ...values, subject: event.target.value })}
        error={errors.subject}
        disabled={readOnly}
      />
      {readOnly ? (
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-paper p-4 text-sm">{values.body}</pre>
      ) : (
        <BodyEditor
          id="newsletter-body"
          label="Newsletter"
          value={values.body}
          onChange={(body) => setValues({ ...values, body })}
          error={errors.body}
          maxLength={20000}
          rows={12}
        />
      )}
      {readOnly ? (
        <p className="text-sm text-ink-soft">
          {newsletter.status === 'sent'
            ? `Sent ${formatDateTime(newsletter.sentAt)} to ${newsletter.sentCount} of ${newsletter.recipientCount} subscribers${newsletter.failedCount ? ` (${newsletter.failedCount} failed)` : ''}.`
            : `Sending to ${newsletter.recipientCount} subscribers…`}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            loading={busy === 'save'}
            onClick={() =>
              run('save', async () => {
                await save()
                toast.show('Draft saved')
              })
            }
          >
            Save draft
          </Button>
          <Button
            variant="outline"
            loading={busy === 'test'}
            onClick={() =>
              run('test', async () => {
                const id = await save()
                const { message } = await adminNewsletterApi.testCampaign(id)
                toast.show(message)
              })
            }
          >
            Send me a test
          </Button>
          <Button variant="accent" disabled={!subscribers || Boolean(busy)} onClick={() => setConfirming(true)}>
            Send to {subscribers ?? 0} subscribers
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={`Send to ${subscribers} subscribers?`}
        message="Every subscriber gets it now, with their own unsubscribe link. A newsletter can be sent only once."
        confirmLabel="Send now"
        onClose={() => setConfirming(false)}
        onConfirm={() =>
          run('send', async () => {
            const id = await save()
            const { message } = await adminNewsletterApi.sendCampaign(id)
            toast.show(message)
            onChanged()
            onClose()
          })
        }
      />
    </div>
  )
}

function NewslettersPanel() {
  const queryClient = useQueryClient()
  const campaigns = useQuery({ queryKey: ['admin', 'newsletters'], queryFn: () => adminNewsletterApi.campaigns() })
  const [open, setOpen] = useState(null) // { newsletter? }
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'newsletters'] })
  const subscribers = campaigns.data?.meta?.subscribers
  const items = campaigns.data?.data ?? []

  return (
    <Panel
      title="Newsletters"
      actions={
        <Button size="sm" onClick={() => setOpen({})}>
          New newsletter
        </Button>
      }
    >
      {campaigns.isError ? (
        <ErrorState error={campaigns.error} onRetry={campaigns.refetch} />
      ) : campaigns.isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length ? (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item._id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <button type="button" onClick={() => setOpen({ newsletter: item })} className="text-left font-medium hover:underline">
                  {item.subject}
                </button>
                <p className="text-xs text-muted">
                  {item.status === 'sent'
                    ? `Sent ${formatDateTime(item.sentAt)} · ${item.sentCount} of ${item.recipientCount}`
                    : `Created ${formatDateTime(item.createdAt)}`}
                </p>
              </div>
              <Badge tone={NEWSLETTER_STATUS[item.status].tone}>{NEWSLETTER_STATUS[item.status].label}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">No newsletters yet. Write one, send yourself a test, then send it to your subscribers.</p>
      )}
      <Modal open={Boolean(open)} size="lg" title={open?.newsletter ? open.newsletter.subject : 'New newsletter'} onClose={() => setOpen(null)}>
        {open ? (
          <NewsletterEditor
            key={open.newsletter?._id ?? 'new'}
            newsletter={open.newsletter}
            subscribers={subscribers}
            onClose={() => setOpen(null)}
            onChanged={refresh}
          />
        ) : null}
      </Modal>
    </Panel>
  )
}

export function SubscribersPage() {
  useDocumentTitle('Newsletter · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [acting, setActing] = useState(null)
  const params = { status: list.get('status'), search: list.get('search'), page: list.page, limit: 20 }
  const subscribers = useQuery({
    queryKey: ['admin', 'subscribers', params],
    queryFn: () => adminNewsletterApi.list(params),
    placeholderData: keepPreviousData,
  })
  const next = acting?.status === 'subscribed' ? 'unsubscribed' : 'subscribed'

  const confirm = async () => {
    await adminNewsletterApi.setStatus(acting._id, next)
    queryClient.invalidateQueries({ queryKey: ['admin', 'subscribers'] })
    toast.show(next === 'unsubscribed' ? `${acting.email} unsubscribed` : `${acting.email} subscribed again`)
  }

  const columns = [
    { key: 'email', header: 'Email', render: (row) => <span className="font-medium [overflow-wrap:anywhere]">{row.email}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.status === 'subscribed' ? 'new' : 'muted'}>
          {row.status === 'subscribed' ? 'Subscribed' : 'Unsubscribed'}
        </Badge>
      ),
    },
    { key: 'source', header: 'Signed up from', render: (row) => <span className="capitalize text-ink-soft">{row.source}</span> },
    {
      key: 'subscribedAt',
      header: 'Date',
      render: (row) => (
        <span className="text-sm text-ink-soft">
          {formatDateTime(row.status === 'subscribed' ? row.subscribedAt : row.unsubscribedAt)}
          <span className="block text-xs text-muted">{row.status === 'subscribed' ? 'subscribed' : 'left'}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <Button size="sm" variant="outline" onClick={() => setActing(row)}>
          {row.status === 'subscribed' ? 'Unsubscribe' : 'Subscribe again'}{' '}
          <span className="sr-only">{row.email}</span>
        </Button>
      ),
    },
  ]

  const subscribed = subscribers.data?.meta.subscribed
  return (
    <div>
      <PageHeader
        title="Newsletter"
        actions={<DownloadCsvButton kind="subscribers" params={{ status: params.status }} />}
        description={`${subscribed === undefined ? '…' : subscribed} subscribed. Sign-ups come from the homepage and the footer; each newsletter email carries the reader's own unsubscribe link.`}
      />
      <div className="mb-6">
        <NewslettersPanel />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          value={params.search}
          onChange={(value) => list.setFilter('search', value)}
          label="Search subscribers"
          placeholder="Email"
        />
        <FilterSelect
          label="Status"
          value={params.status}
          onChange={(value) => list.setFilter('status', value)}
          options={[
            { value: 'subscribed', label: 'Subscribed' },
            { value: 'unsubscribed', label: 'Unsubscribed' },
          ]}
        />
      </div>
      <DataTable
        caption="Newsletter subscribers"
        columns={columns}
        rows={subscribers.data?.data}
        isLoading={subscribers.isLoading}
        error={subscribers.error}
        onRetry={subscribers.refetch}
        meta={subscribers.data?.meta}
        onPageChange={list.setPage}
        empty={{ title: 'No subscribers yet', text: 'People who sign up on the homepage or in the footer appear here.' }}
      />
      <ConfirmDialog
        open={Boolean(acting)}
        title={next === 'unsubscribed' ? 'Unsubscribe this email?' : 'Subscribe this email again?'}
        message={
          next === 'unsubscribed'
            ? `${acting?.email} will not get the newsletter.`
            : `Only do this if ${acting?.email} asked to join again.`
        }
        confirmLabel={next === 'unsubscribed' ? 'Unsubscribe' : 'Subscribe again'}
        tone={next === 'unsubscribed' ? 'danger' : 'primary'}
        onConfirm={confirm}
        onClose={() => setActing(null)}
      />
    </div>
  )
}
