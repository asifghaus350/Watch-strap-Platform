import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'

import { orderApi } from '../../api/endpoints'
import OrderStatusTimeline from '../../components/account/OrderStatusTimeline'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPhone, formatPrice, pluralize } from '../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, WHATSAPP_EVENT, WHATSAPP_STATUS, formatDateTime } from '../../utils/orders'
import { TextAreaField } from '../components/fields'
import { ConfirmDialog } from '../components/Modal'
import PageHeader, { Panel } from '../components/PageHeader'
import { thumbnail } from '../../utils/images'

/** The forward steps an admin can take, in words, with a hint for the note. */
const STEPS = {
  confirmed: { action: 'Confirm order', hint: 'e.g. Called the customer to confirm the COD order' },
  processing: { action: 'Start packing', hint: 'Optional note for the team' },
  shipped: { action: 'Mark as shipped', hint: 'Courier and tracking number, e.g. Delhivery AWB 1234567890' },
  delivered: { action: 'Mark as delivered', hint: 'Optional, e.g. Received by the customer' },
}

function NextStep({ order, onChange }) {
  const next = order.actions.nextStatuses.find((status) => STEPS[status])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!next) {
    if (order.orderStatus === 'pending' && order.paymentMethod === 'mock') {
      return (
        <p className="text-sm text-ink-soft">
          Waiting for the customer&apos;s online payment. The order is confirmed automatically once it is paid.
        </p>
      )
    }
    return <p className="text-sm text-ink-soft">Nothing left to do: this order is {ORDER_STATUS[order.orderStatus].label.toLowerCase()}.</p>
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onChange(next, note.trim())
      setNote('')
    } catch (changeError) {
      setError(changeError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm">
        Now <strong>{ORDER_STATUS[order.orderStatus].label}</strong> → next <strong>{ORDER_STATUS[next].label}</strong>
      </p>
      <TextAreaField
        id="status-note"
        label="Note (optional)"
        rows={2}
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={STEPS[next].hint}
        hint="Shown to the customer in their order timeline."
      />
      {error ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="accent" loading={busy}>
        {STEPS[next].action}
      </Button>
    </form>
  )
}

function EndOrder({ order, onChange }) {
  const [dialog, setDialog] = useState(null) // 'cancelled' | 'returned'
  const [reason, setReason] = useState('')
  const canReturn = order.actions.nextStatuses.includes('returned')
  const canCancel = order.actions.nextStatuses.includes('cancelled')

  if (!canCancel && !canReturn) return null

  const paid = order.paymentStatus === 'paid'
  const copy = {
    cancelled: {
      title: `Cancel order ${order.orderNumber}?`,
      message: `The stock goes back on sale${order.couponCode ? ', the coupon use is released' : ''}${
        paid ? ` and ${formatPrice(order.total)} is marked refunded` : ''
      }. This cannot be undone.`,
      label: 'Cancel order',
    },
    returned: {
      title: `Mark order ${order.orderNumber} as returned?`,
      message: `The straps go back into stock${paid ? ` and ${formatPrice(order.total)} is marked refunded` : ''}. This cannot be undone.`,
      label: 'Mark as returned',
    },
  }[dialog || 'cancelled']

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {canCancel ? (
          <Button variant="outline" size="sm" onClick={() => setDialog('cancelled')}>
            Cancel order
          </Button>
        ) : null}
        {canReturn ? (
          <Button variant="outline" size="sm" onClick={() => setDialog('returned')}>
            Mark as returned
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={Boolean(dialog)}
        title={copy.title}
        message={copy.message}
        confirmLabel={copy.label}
        cancelLabel="Keep order"
        onClose={() => {
          setDialog(null)
          setReason('')
        }}
        onConfirm={() => onChange(dialog, reason.trim())}
      >
        <div className="mt-4">
          <TextAreaField
            id="end-reason"
            label="Reason"
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={dialog === 'returned' ? 'e.g. Strap too short' : 'e.g. Customer asked by phone'}
          />
        </div>
      </ConfirmDialog>
    </>
  )
}

const STATUS_TONE = { sent: 'text-success', logged: 'text-muted', sending: 'text-muted', failed: 'text-sale', skipped: 'text-sale' }

/** The WhatsApp updates of an order: where they go, each one's outcome, and "Send again". */
function WhatsAppPanel({ order, onResend }) {
  const [sending, setSending] = useState(null)
  const updates = order.whatsappUpdates ?? []
  const phone = order.whatsapp?.phone

  const resend = async (event) => {
    setSending(event)
    try {
      await onResend(event)
    } finally {
      setSending(null)
    }
  }

  return (
    <Panel title="WhatsApp updates">
      <p className="text-sm text-ink-soft">{phone ? `To ${formatPhone(phone)}` : 'Off: the customer did not ask for them, or turned them off.'}</p>
      {updates.length ? (
        <ul className="mt-3 space-y-3 text-sm">
          {updates.map((update) => (
            <li key={update._id}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{WHATSAPP_EVENT[update.event]}</span>
                <span className={`text-xs ${STATUS_TONE[update.status]}`}>{WHATSAPP_STATUS[update.status]}</span>
              </div>
              <p className="text-xs text-muted">
                {formatDateTime(update.sentAt || update.createdAt)}
                {update.attempts > 1 ? ` · ${update.attempts} tries` : ''}
              </p>
              {update.error ? <p className="mt-1 break-words text-xs text-sale">{update.error}</p> : null}
              {phone && ['failed', 'skipped'].includes(update.status) ? (
                <Button size="sm" variant="outline" className="mt-2" loading={sending === update.event} onClick={() => resend(update.event)}>
                  Send again <span className="sr-only">{WHATSAPP_EVENT[update.event]}</span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : phone ? (
        <p className="mt-2 text-xs text-muted">Nothing sent yet.</p>
      ) : null}
    </Panel>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

export default function OrderDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const toast = useToast()

  const { data: order, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'order', id],
    queryFn: () => orderApi.get(id).then((envelope) => envelope.data),
  })
  useDocumentTitle(order ? `${order.orderNumber} · Admin` : 'Order · Admin')

  const resendWhatsApp = async (event) => {
    try {
      const { data, message } = await orderApi.resendWhatsApp(id, event)
      queryClient.setQueryData(['admin', 'order', id], data)
      toast.show(message)
    } catch (err) {
      toast.show(err.message, { tone: 'error' })
    }
  }

  const changeStatus = async (status, note) => {
    const { data, message } = await orderApi.setStatus(id, status, note || undefined)
    queryClient.setQueryData(['admin', 'order', id], data)
    queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    toast.show(message)
  }

  const back = { to: '/admin/orders', label: 'All orders' }

  if (isError) {
    return (
      <div>
        <PageHeader title="Order" back={back} />
        <ErrorState error={error} onRetry={error?.status === 404 ? undefined : refetch} />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Order" back={back} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  const status = ORDER_STATUS[order.orderStatus]
  const address = order.shippingAddress
  const customer = order.userId

  return (
    <div>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {order.orderNumber}
            <Badge tone={status.tone}>{status.label}</Badge>
          </span>
        }
        description={`Placed ${formatDateTime(order.createdAt)} · ${PAYMENT_METHOD[order.paymentMethod]} · ${PAYMENT_STATUS[order.paymentStatus]}`}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Panel title="Next step">
            <NextStep key={order.orderStatus} order={order} onChange={changeStatus} />
            <div className="mt-5 border-t border-line pt-5">
              <EndOrder order={order} onChange={changeStatus} />
            </div>
          </Panel>

          <Panel
            title={`Items (${pluralize(
              order.items.filter((item) => !item.isGift).reduce((sum, item) => sum + item.quantity, 0),
              'unit'
            )}${order.items.some((item) => item.isGift) ? ' + free gift' : ''})`}
          >
            <ul className="divide-y divide-line">
              {/* Sold items first, then the free gift (packed too, but not sold). */}
              {[...order.items].sort((a, b) => Number(Boolean(a.isGift)) - Number(Boolean(b.isGift))).map((item) => (
                <li key={`${item.variantId}-${item.isGift ? 'gift' : 'sale'}`} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-sand">
                    {item.image ? <img src={thumbnail(item.image)} alt="" className="size-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">
                      {item.isGift ? (
                        <span className="mr-2 inline-block rounded-full bg-brand px-2 py-0.5 align-middle text-[11px] font-semibold uppercase tracking-wide text-white">
                          Free gift
                        </span>
                      ) : null}
                      {item.productName}
                    </p>
                    <p className="text-muted">{[item.variantName, item.attributes?.material].filter(Boolean).join(' · ')}</p>
                    <p className="text-xs text-muted">SKU {item.sku}</p>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <p className="font-medium">{formatPrice(item.lineTotal)}</p>
                    <p className="text-xs text-muted">
                      {item.quantity} × {formatPrice(item.unitPrice)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-4 border-t border-line pt-3">
              <Row label="Subtotal">{formatPrice(order.subtotal)}</Row>
              {(order.promotions ?? [])
                .filter((promotion) => promotion.discount > 0)
                .map((promotion) => (
                  <Row key={promotion.promotionId} label={`${promotion.type === 'set' ? 'Set' : 'Offer'}: ${promotion.title}`}>
                    −{formatPrice(promotion.discount)}
                  </Row>
                ))}
              {order.discount > 0 ? <Row label={`Coupon ${order.couponCode}`}>−{formatPrice(order.discount)}</Row> : null}
              <Row label="Delivery">{order.shippingFee === 0 ? 'Free' : formatPrice(order.shippingFee)}</Row>
              <div className="mt-1 flex justify-between border-t border-line pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Timeline">
            <OrderStatusTimeline status={order.orderStatus} history={order.statusHistory} showActor />
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Customer">
            <p className="font-medium">{customer?.name ?? 'Deleted account'}</p>
            {customer?.email ? (
              <a href={`mailto:${customer.email}`} className="text-sm text-ink-soft underline-offset-2 hover:underline">
                {customer.email}
              </a>
            ) : null}
            {customer?.phone ? (
              <a href={`tel:+91${customer.phone}`} className="block text-sm text-ink-soft underline-offset-2 hover:underline">
                {formatPhone(customer.phone)}
              </a>
            ) : null}
            <p className="mt-1 text-xs text-muted">{pluralize(order.customerOrderCount ?? 1, 'order')} in total</p>
          </Panel>

          <Panel title="Ship to">
            <address className="text-sm not-italic leading-relaxed text-ink-soft">
              <span className="block font-medium text-ink">{address.fullName}</span>
              {[address.addressLine1, address.addressLine2].filter(Boolean).join(', ')}
              <br />
              {address.city}, {address.state} {address.postalCode}
              <br />
              <a href={`tel:+91${address.phone}`} className="underline-offset-2 hover:underline">
                +91 {address.phone}
              </a>
            </address>
            {order.notes ? (
              <p className="mt-3 rounded-lg bg-cognac-soft px-3 py-2 text-sm text-cognac-dark">
                <strong>Customer note:</strong> {order.notes}
              </p>
            ) : null}
          </Panel>

          <Panel title="Payment">
            <dl>
              <Row label="Method">{PAYMENT_METHOD[order.paymentMethod]}</Row>
              <Row label="Status">{PAYMENT_STATUS[order.paymentStatus]}</Row>
              <Row label="Amount">{formatPrice(order.payment?.amount ?? order.total)}</Row>
              {order.payment?.transactionId ? (
                <Row label="Reference">
                  <span className="break-all text-xs">{order.payment.transactionId}</span>
                </Row>
              ) : null}
              {order.payment?.paidAt ? <Row label="Paid">{formatDateTime(order.payment.paidAt)}</Row> : null}
              {order.payment?.refundedAt ? <Row label="Refunded">{formatDateTime(order.payment.refundedAt)}</Row> : null}
              {order.payment?.failureReason && order.paymentStatus === 'failed' ? (
                <Row label="Last attempt">
                  <span className="text-sale">{order.payment.failureReason}</span>
                </Row>
              ) : null}
            </dl>
          </Panel>

          <WhatsAppPanel order={order} onResend={resendWhatsApp} />
        </div>
      </div>
    </div>
  )
}
