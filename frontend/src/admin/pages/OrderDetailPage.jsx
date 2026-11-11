import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'

import { orderApi } from '../../api/endpoints'
import OrderStatusTimeline from '../../components/account/OrderStatusTimeline'
import Icon from '../../components/common/Icon'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useSettings } from '../../hooks/useSettings'
import { formatPhone, formatPrice, pluralize } from '../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, UPDATE_CHANNEL, WHATSAPP_EVENT, formatDateTime, updateStatus } from '../../utils/orders'
import { can } from '../../utils/permissions'
import { TextAreaField, TextField } from '../components/fields'
import { ConfirmDialog } from '../components/Modal'
import PageHeader, { Panel } from '../components/PageHeader'
import { thumbnail } from '../../utils/images'
import { saveBlob } from '../../utils/download'
import { RETURN_STATUS } from '../../utils/returns'

/**
 * Each watch unit's serial number (M11 Part 4): needed before the order
 * ships, printed on the invoice, kept for warranty claims. Fixed once the
 * order is delivered or its invoice is issued.
 */
function SerialsPanel({ order, onSave }) {
  const { user } = useAuth()
  const watches = order.items.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === 'watch' && !item.isGift)
  const [values, setValues] = useState(() =>
    Object.fromEntries(watches.map(({ item, index }) => [index, Array.from({ length: item.quantity }, (_, unit) => item.serialNumbers?.[unit] ?? '')]))
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!watches.length) return null

  const locked = !can(user, 'fulfilment') || ['delivered', 'cancelled', 'returned'].includes(order.orderStatus) || Boolean(order.invoice?.number)
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave(watches.map(({ index }) => ({ index, serialNumbers: values[index].map((value) => value.trim()) })))
    } catch (err) {
      setError(err.fieldErrors ? Object.values(err.fieldErrors)[0] : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="Watch serial numbers">
      {order.missingSerials ? (
        <p className="mb-3 rounded-lg bg-cognac-soft px-3 py-2 text-sm text-cognac-dark">Needed before this order can ship.</p>
      ) : null}
      <form onSubmit={save} className="space-y-3">
        {watches.map(({ item, index }) =>
          values[index].map((value, unit) => (
            <TextField
              key={`${index}-${unit}`}
              id={`serial-${index}-${unit}`}
              label={`${item.productName}${item.quantity > 1 ? ` (${unit + 1} of ${item.quantity})` : ''}`}
              value={value}
              disabled={locked}
              maxLength={40}
              onChange={(event) =>
                setValues({ ...values, [index]: values[index].map((current, position) => (position === unit ? event.target.value : current)) })
              }
            />
          ))
        )}
        {error ? (
          <p role="alert" className="text-sm text-sale">
            {error}
          </p>
        ) : null}
        {locked ? (
          <p className="text-xs text-muted">{order.invoice?.number ? 'Printed on invoice ' + order.invoice.number + '.' : 'These can no longer change.'}</p>
        ) : (
          <Button type="submit" size="sm" loading={busy}>
            Save serial numbers
          </Button>
        )}
      </form>
    </Panel>
  )
}

/** Staff download of the GST invoice (issued on first download once confirmed). */
function InvoiceButton({ order }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!order.invoice?.ready) return null
  const download = async () => {
    setBusy(true)
    try {
      const { blob, filename } = await orderApi.invoice(order._id)
      saveBlob(blob, filename)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="outline" className="mt-3" onClick={download} loading={busy}>
      <Icon name="archive" className="size-4" />
      {order.invoice.number ? `Invoice ${order.invoice.number}` : 'Issue and download invoice'}
    </Button>
  )
}

/** The packing slip: what goes in the box, where it goes, what the courier collects (confirmed orders on). */
function PackingSlipButton({ order }) {
  const toast = useToast()
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  if (!can(user, 'fulfilment') || !['confirmed', 'processing', 'shipped', 'delivered'].includes(order.orderStatus)) return null
  const download = async () => {
    setBusy(true)
    try {
      const { blob, filename } = await orderApi.packingSlip(order._id)
      saveBlob(blob, filename)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="outline" className="mt-3" onClick={download} loading={busy}>
      <Icon name="box" className="size-4" />
      Packing slip
    </Button>
  )
}

/** The forward steps an admin can take, in words, with a hint for the note. */
const STEPS = {
  confirmed: { action: 'Confirm order', hint: 'e.g. Called the customer to confirm the COD order' },
  processing: { action: 'Start packing', hint: 'Optional note for the team' },
  shipped: { action: 'Mark as shipped', hint: 'Optional note, e.g. Packed in a gift box' },
  delivered: { action: 'Mark as delivered', hint: 'Optional, e.g. Received by the customer' },
}

const EMPTY_PARCEL = { courier: '', awb: '', trackingUrl: '' }
const parcelOf = (order) => ({
  courier: order.shipment?.courier ?? '',
  awb: order.shipment?.awb ?? '',
  trackingUrl: order.shipment?.trackingUrl ?? '',
})

/** Courier, tracking number and tracking link (D43). `prefix` keeps the ids apart. */
function ParcelFields({ prefix, values, onChange, errors = {} }) {
  const set = (name) => (event) => onChange({ ...values, [name]: event.target.value })
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField id={`${prefix}-courier`} label="Courier" maxLength={80} value={values.courier} onChange={set('courier')} error={errors.courier} placeholder="e.g. Delhivery" />
      <TextField id={`${prefix}-awb`} label="Tracking number (AWB)" maxLength={40} value={values.awb} onChange={set('awb')} error={errors.awb} />
      <div className="sm:col-span-2">
        <TextField
          id={`${prefix}-link`}
          label="Tracking link (optional)"
          type="url"
          maxLength={300}
          value={values.trackingUrl}
          onChange={set('trackingUrl')}
          error={errors.trackingUrl}
          placeholder="https://"
        />
      </div>
    </div>
  )
}

function NextStep({ order, onChange }) {
  const next = order.actions.nextStatuses.find((status) => STEPS[status])
  const [note, setNote] = useState('')
  const [parcel, setParcel] = useState(() => parcelOf(order))
  const [fieldErrors, setFieldErrors] = useState({})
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
    setFieldErrors({})
    try {
      // Shipping: the courier details go with the step, so the customer's "shipped" message has them.
      const shipment = next === 'shipped' && (parcel.courier || parcel.awb || parcel.trackingUrl) ? parcel : undefined
      await onChange(next, note.trim(), shipment)
      setNote('')
    } catch (changeError) {
      setFieldErrors(
        Object.fromEntries(Object.entries(changeError.fieldErrors || {}).map(([field, message]) => [field.replace('shipment.', ''), message]))
      )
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
      {next === 'shipped' ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Parcel</legend>
          <ParcelFields prefix="ship" values={parcel} onChange={setParcel} errors={fieldErrors} />
        </fieldset>
      ) : null}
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

/**
 * The updates sent to the customer (D43): email, WhatsApp (when they asked)
 * and SMS, each one's outcome, and "Send again" for one that did not go out.
 */
function UpdatesPanel({ order, onResend }) {
  const [sending, setSending] = useState(null)
  const updates = order.orderUpdates ?? order.whatsappUpdates ?? []
  const phone = order.whatsapp?.phone

  const resend = async (update) => {
    setSending(update._id)
    try {
      await onResend(update.channel ?? 'whatsapp', update.event)
    } finally {
      setSending(null)
    }
  }

  return (
    <Panel title="Customer updates">
      <p className="text-sm text-ink-soft">
        WhatsApp: {phone ? formatPhone(phone) : 'off (not asked for, or turned off)'}
      </p>
      {updates.length ? (
        <ul className="mt-3 space-y-3 text-sm">
          {updates.map((update) => (
            <li key={update._id}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">
                  {WHATSAPP_EVENT[update.event]} <span className="font-normal text-muted">· {UPDATE_CHANNEL[update.channel ?? 'whatsapp']}</span>
                </span>
                <span className={`text-right text-xs ${STATUS_TONE[update.status]}`}>{updateStatus(update)}</span>
              </div>
              <p className="break-all text-xs text-muted">
                {update.channel === 'email' ? update.to : formatPhone(update.to)} · {formatDateTime(update.sentAt || update.createdAt)}
                {update.attempts > 1 ? ` · ${update.attempts} tries` : ''}
              </p>
              {update.error ? <p className="mt-1 break-words text-xs text-sale">{update.error}</p> : null}
              {['failed', 'skipped'].includes(update.status) && (update.channel !== 'whatsapp' || phone) ? (
                <Button size="sm" variant="outline" className="mt-2" loading={sending === update._id} onClick={() => resend(update)}>
                  Send again{' '}
                  <span className="sr-only">
                    {WHATSAPP_EVENT[update.event]} by {UPDATE_CHANNEL[update.channel ?? 'whatsapp']}
                  </span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted">Nothing sent yet.</p>
      )}
    </Panel>
  )
}

const SHIPPABLE = ['confirmed', 'processing', 'shipped', 'delivered']

/** The parcel (D43): courier and tracking, typed in or booked with Shiprocket. */
function ParcelPanel({ order, onSave, onBook }) {
  const { user } = useAuth()
  const { features } = useSettings()
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState(EMPTY_PARCEL)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null) // 'save' | 'book'
  const parcel = order.shipment
  const mayEdit = can(user, 'fulfilment') && SHIPPABLE.includes(order.orderStatus)
  const mayBook = mayEdit && features?.courierBooking && ['confirmed', 'processing'].includes(order.orderStatus) && !parcel?.awb

  if (!parcel?.awb && !parcel?.courier && !mayEdit) return null

  const run = async (kind, action) => {
    setBusy(kind)
    setError('')
    setErrors({})
    try {
      await action()
      setEditing(false)
    } catch (err) {
      setErrors(err.fieldErrors || {})
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel title="Parcel">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            run('save', () => onSave(values))
          }}
          className="space-y-3"
        >
          <ParcelFields prefix="parcel" values={values} onChange={setValues} errors={errors} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy === 'save'}>
              Save courier details
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {parcel?.awb || parcel?.courier ? (
            <dl>
              {parcel.courier ? <Row label="Courier">{parcel.courier}</Row> : null}
              {parcel.awb ? <Row label="Tracking number">{parcel.awb}</Row> : null}
              {parcel.lastStatus ? <Row label="Courier says">{parcel.lastStatus.toLowerCase()}</Row> : null}
              {parcel.provider === 'shiprocket' ? <Row label="Booked">Shiprocket</Row> : null}
            </dl>
          ) : (
            <p className="text-sm text-ink-soft">No courier yet.</p>
          )}
          {parcel?.trackingUrl ? (
            <a href={parcel.trackingUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2">
              Open tracking <Icon name="external" className="size-3.5" />
            </a>
          ) : null}
          {mayEdit ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {mayBook ? (
                <Button size="sm" variant="accent" loading={busy === 'book'} onClick={() => run('book', onBook)}>
                  Book with Shiprocket
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setValues(parcelOf(order))
                  setEditing(true)
                }}
              >
                {parcel?.awb ? 'Edit courier details' : 'Enter courier details'}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {error ? (
        <p role="alert" className="mt-3 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {error}
        </p>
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

  const resendUpdate = async (channel, event) => {
    try {
      const { data, message } = await orderApi.resendUpdate(id, channel, event)
      queryClient.setQueryData(['admin', 'order', id], data)
      toast.show(message)
    } catch (err) {
      toast.show(err.message, { tone: 'error' })
    }
  }

  const changeStatus = async (status, note, shipment) => {
    const { data, message } = await orderApi.setStatus(id, status, note || undefined, ...(shipment ? [shipment] : []))
    queryClient.setQueryData(['admin', 'order', id], data)
    queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    toast.show(message)
  }

  const saveParcel = async (shipment) => {
    const { data, message } = await orderApi.setShipment(id, shipment)
    queryClient.setQueryData(['admin', 'order', id], data)
    toast.show(message)
  }

  const bookCourier = async () => {
    const { data, message } = await orderApi.bookCourier(id)
    queryClient.setQueryData(['admin', 'order', id], data)
    toast.show(message)
  }

  const saveSerials = async (items) => {
    const { data, message } = await orderApi.setSerials(id, items)
    queryClient.setQueryData(['admin', 'order', id], data)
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
                    {item.serialNumbers?.length ? <p className="text-xs text-muted">Serial {item.serialNumbers.join(', ')}</p> : null}
                    {item.returnedQuantity ? <p className="text-xs font-medium text-sale">{item.returnedQuantity} returned</p> : null}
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
              {order.refundedAmount > 0 ? <Row label="Refunded for returns">−{formatPrice(order.refundedAmount)}</Row> : null}
            </dl>
          </Panel>

          <Panel title="Timeline">
            <OrderStatusTimeline status={order.orderStatus} history={order.statusHistory} returns={order.returns} showActor />
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Customer">
            <p className="font-medium">
              {customer?.name ?? 'Deleted account'}
              {customer?.isGuest ? <span className="ml-2 text-xs font-normal text-muted">Guest checkout</span> : null}
            </p>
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
            <div className="flex flex-wrap gap-2">
              <InvoiceButton order={order} />
              <PackingSlipButton order={order} />
            </div>
          </Panel>

          {order.returns?.length ? (
            <Panel title="Return requests">
              <ul className="space-y-2">
                {order.returns.map((request) => (
                  <li key={request._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Link to={`/admin/returns/${request._id}`} className="font-medium underline-offset-2 hover:underline">
                      {request.returnNumber}
                    </Link>
                    <Badge tone={RETURN_STATUS[request.status].tone}>{RETURN_STATUS[request.status].staffLabel}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <SerialsPanel key={order.updatedAt} order={order} onSave={saveSerials} />

          <ParcelPanel order={order} onSave={saveParcel} onBook={bookCourier} />

          <UpdatesPanel order={order} onResend={resendUpdate} />
        </div>
      </div>
    </div>
  )
}
