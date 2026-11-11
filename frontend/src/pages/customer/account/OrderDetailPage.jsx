import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import OrderStatusTimeline from '../../../components/account/OrderStatusTimeline'
import ExpectedDelivery from '../../../components/account/ExpectedDelivery'
import ParcelInfo from '../../../components/account/ParcelInfo'
import { ReturnRequestCard, ReturnRequestForm } from '../../../components/account/ReturnRequests'
import WhatsAppUpdates from '../../../components/account/WhatsAppUpdates'
import Icon from '../../../components/common/Icon'
import { Badge, Button, ErrorState, Skeleton } from '../../../components/common/ui'
import { useToast } from '../../../context/ToastContext'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useCancelOrder, useOrder } from '../../../hooks/useOrders'
import { formatPhone, formatPrice, offerTitle } from '../../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, formatDateTime, paymentLabel } from '../../../utils/orders'
import { Modal } from '../../../components/common/Modal'
import ReviewForm from '../../../components/reviews/ReviewForm'
import ReviewStatus from '../../../components/reviews/ReviewStatus'
import { useMyReviews } from '../../../hooks/useMyReviews'
import { thumbnail } from '../../../utils/images'
import { orderApi } from '../../../api/endpoints'
import { useSettings } from '../../../hooks/useSettings'
import { saveBlob } from '../../../utils/download'
import { returnWindows } from '../../../utils/returns'

/** The GST invoice (M11 Part 4): a download once the order is confirmed. */
function InvoiceLink({ order, guest }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (order.orderStatus === 'cancelled') return null
  if (!order.invoice?.ready) {
    return <p className="mt-3 text-xs text-muted">Your GST invoice can be downloaded here once the order is confirmed and packed.</p>
  }
  const download = async () => {
    setBusy(true)
    try {
      const { blob, filename } = await orderApi.invoice(order._id, { guestLink: guest })
      saveBlob(blob, filename)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="outline" className="mt-4" onClick={download} loading={busy}>
      <Icon name="archive" className="size-4" />
      Download GST invoice{order.invoice.number ? ` (${order.invoice.number})` : ''}
    </Button>
  )
}

/**
 * Return windows by kind once delivered (M11 Part 4), the return requests
 * of this order and the way to ask for one (customer item 6).
 */
function ReturnsPanel({ order, guest }) {
  const settings = useSettings()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const windows = returnWindows(order, settings)
  const requests = order.returns ?? []
  if (!windows.length && !requests.length) return null
  const when = (date) => date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['order', order._id] })

  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6" aria-labelledby="returns-heading">
      <h3 id="returns-heading" className="font-sans text-base font-semibold">
        Returns
      </h3>
      {windows.length ? (
        <ul className="mt-3 space-y-2 text-sm">
          {windows.map((window) => (
            <li key={window.key} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span>
                <span className="font-medium">{window.label}</span>
                <span className="text-ink-soft"> · {window.until ? `${window.length}, ${window.terms}` : 'not returnable'}</span>
              </span>
              {window.until ? <span className={window.open ? 'text-forest' : 'text-muted'}>{window.open ? `Until ${when(window.until)}` : `Closed ${when(window.until)}`}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {requests.length ? (
        <ul className="mt-4 space-y-3">
          {requests.map((request) => (
            <ReturnRequestCard key={request._id} request={request} orderId={order._id} onChanged={refresh} />
          ))}
        </ul>
      ) : null}
      {order.actions.canRequestReturn ? (
        <Button size="sm" variant="outline" className="mt-4" onClick={() => setAsking(true)}>
          Request a return
        </Button>
      ) : null}
      <Modal open={asking} size="lg" title={`Return items from order ${order.orderNumber}`} onClose={() => setAsking(false)}>
        {asking ? (
          <ReturnRequestForm
            order={order}
            guest={guest}
            onCancel={() => setAsking(false)}
            onSent={(_request, message) => {
              toast.show(message)
              setAsking(false)
              refresh()
            }}
          />
        ) : null}
      </Modal>
    </section>
  )
}

/**
 * "Buy again" (E49): the order's items back in the cart, then the cart.
 * What could not go in (sold out, switched off, vintage) is named.
 */
function BuyAgainButton({ order }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const buyAgain = async () => {
    setBusy(true)
    try {
      const { data, message } = await orderApi.buyAgain(order._id)
      queryClient.setQueryData(['cart'], data.cart)
      const left = data.skipped.map((line) => `${line.name} (${line.reason.toLowerCase()})`).join(', ')
      if (!data.added.length) {
        toast.show(left ? `${message}: ${left}` : message, { tone: 'error' })
        return
      }
      toast.show(left ? `${message}. Not added: ${left}` : message)
      navigate('/cart')
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={buyAgain} loading={busy}>
      <Icon name="bag" className="size-4" />
      Buy again
    </Button>
  )
}

/** Under each item of a delivered order: write a review, or see where it stands. */
function ItemReview({ item, review, onOpen }) {
  if (!review) {
    return (
      <Button variant="outline" size="sm" className="mt-2" onClick={() => onOpen({ item })}>
        <Icon name="sparkle" className="size-4" />
        Write a review
      </Button>
    )
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-xs text-cognac" aria-label={`You rated it ${review.rating} out of 5`}>
        {'★'.repeat(review.rating)}
        <span className="text-line">{'★'.repeat(5 - review.rating)}</span>
      </span>
      <ReviewStatus review={review} />
      <button type="button" onClick={() => onOpen({ item, review })} className="text-xs font-medium underline underline-offset-2">
        Edit review
      </button>
    </div>
  )
}

function PlacedBanner({ order, guest }) {
  const paid = order.paymentStatus === 'paid'

  return (
    <div className="rounded-card bg-brand px-6 py-6 text-white sm:px-8">
      <div className="flex items-start gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Icon name="check" className="size-5" strokeWidth={2.5} />
        </span>
        <div>
          <h2 className="font-sans text-xl font-semibold">Thank you, your order is placed</h2>
          <p className="mt-1 text-sm text-white/80">
            {paid
              ? `We have received your payment of ${formatPrice(order.total)}.`
              : `Please keep ${formatPrice(order.total)} ready for the courier.`}{' '}
            We will send updates as your strap is packed and shipped.
          </p>
          {guest ? (
            <p className="mt-2 text-sm text-white/80">
              Keep your order number <strong className="text-white">{order.orderNumber}</strong>: with your email or mobile number it
              finds this order on any device under Track order.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function CancelPanel({ order }) {
  const cancel = useCancelOrder(order._id)
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')

  const confirm = async () => {
    try {
      await cancel.mutateAsync(reason.trim() || undefined)
      toast.show(`Order ${order.orderNumber} cancelled`)
      setOpen(false)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Cancel order
      </Button>
    )
  }

  return (
    <div className="rounded-lg border border-sale/30 bg-sale/5 p-4">
      <p className="text-sm font-medium">Cancel this order?</p>
      <p className="mt-1 text-sm text-ink-soft">
        {order.paymentStatus === 'paid'
          ? `Your payment of ${formatPrice(order.total)} will be refunded.`
          : 'Nothing has been charged.'}
      </p>
      <label htmlFor="cancel-reason" className="mt-3 block text-sm">
        Reason (optional)
      </label>
      <input
        id="cancel-reason"
        value={reason}
        maxLength={200}
        onChange={(event) => setReason(event.target.value)}
        className="mt-1 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
        placeholder="e.g. Ordered the wrong size"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="accent" loading={cancel.isPending} onClick={confirm}>
          Yes, cancel order
        </Button>
        <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={() => setOpen(false)}>
          Keep order
        </Button>
      </div>
    </div>
  )
}

function Totals({ order }) {
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between">
        <dt className="text-ink-soft">Subtotal</dt>
        <dd>{formatPrice(order.subtotal)}</dd>
      </div>
      {(order.promotions ?? [])
        .filter((promotion) => promotion.discount > 0)
        .map((promotion) => (
          <div key={promotion.promotionId} className="flex justify-between gap-3 text-forest">
            <dt>{offerTitle(promotion)}</dt>
            <dd className="shrink-0">−{formatPrice(promotion.discount)}</dd>
          </div>
        ))}
      {order.discount > 0 ? (
        <div className="flex justify-between text-forest">
          <dt>Coupon {order.couponCode}</dt>
          <dd>−{formatPrice(order.discount)}</dd>
        </div>
      ) : null}
      <div className="flex justify-between">
        <dt className="text-ink-soft">Delivery</dt>
        <dd>{order.shippingFee === 0 ? 'Free' : formatPrice(order.shippingFee)}</dd>
      </div>
      <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd>{formatPrice(order.total)}</dd>
      </div>
      {order.refundedAmount > 0 ? (
        <div className="flex justify-between text-forest">
          <dt>Refunded for returns</dt>
          <dd>−{formatPrice(order.refundedAmount)}</dd>
        </div>
      ) : null}
    </dl>
  )
}

/** `guest`: an order from guest checkout (D44), opened with this browser's order link. */
export default function OrderDetailPage({ guest = false }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data: order, isLoading, isError, error, refetch } = useOrder(id)
  const myReviews = useMyReviews()
  const toast = useToast()
  const [reviewing, setReviewing] = useState(null) // { item, review? }
  useDocumentTitle(order ? `Order ${order.orderNumber}` : 'Order')

  if (isError) return <ErrorState error={error} onRetry={error?.status === 404 ? undefined : refetch} />

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const status = ORDER_STATUS[order.orderStatus]
  const address = order.shippingAddress
  const justPlaced = params.get('placed') === '1'

  return (
    <div className="space-y-6">
      <Link to={guest ? '/track-order' : '/account/orders'} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <Icon name="chevronLeft" className="size-4" />
        {guest ? 'Track an order' : 'All orders'}
      </Link>

      {justPlaced ? <PlacedBanner order={order} guest={guest} /> : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl">Order {order.orderNumber}</h2>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">Placed on {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.actions.canPay ? (
            <Button to={`/checkout/pay/${order._id}`} variant="accent" size="sm">
              Pay {formatPrice(order.total)}
            </Button>
          ) : null}
          {!guest && ['delivered', 'cancelled', 'returned'].includes(order.orderStatus) ? <BuyAgainButton order={order} /> : null}
        </div>
      </div>

      {order.actions.canPay && order.paymentStatus === 'failed' ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          Your last payment attempt failed. Your order is reserved: pay now, or cancel it below.
        </p>
      ) : null}

      {/*
        Desktop: every card in the left column and the status alone on the
        right, so a long timeline never leaves a gap under the items. Phones:
        one column (the left column is `contents` there) with the status
        right after the items (`order`).
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <section className="order-1 rounded-card border border-line bg-surface p-5 sm:p-6 lg:order-none">
            <h3 className="font-sans text-base font-semibold">Items</h3>
            <ul className="mt-4 divide-y divide-line">
              {order.items.map((item) => (
                <li key={`${item.variantId}-${item.isGift ? 'gift' : 'sale'}`} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-sand">
                    {item.image ? <img src={thumbnail(item.image)} alt="" className="size-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    {item.isGift ? (
                      <span className="mr-2 inline-block rounded-full bg-brand px-2 py-0.5 align-middle text-[11px] font-semibold uppercase tracking-wide text-white">
                        Free gift
                      </span>
                    ) : null}
                    {item.productSlug ? (
                      <Link to={`${item.kind === 'watch' ? '/reborn/watch' : '/products'}/${item.productSlug}`} className="font-medium hover:underline">
                        {item.productName}
                      </Link>
                    ) : (
                      <p className="font-medium">{item.productName}</p>
                    )}
                    <p className="text-muted">
                      {[item.variantName, `Qty ${item.quantity}`, item.returnedQuantity ? `${item.returnedQuantity} returned` : null].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-muted">SKU {item.sku}</p>
                    {item.serialNumbers?.length ? <p className="text-xs text-muted">Serial {item.serialNumbers.join(', ')}</p> : null}
                    {order.orderStatus === 'delivered' && !guest ? (
                      <ItemReview item={item} review={myReviews.find(order._id, item.variantId)} onOpen={setReviewing} />
                    ) : null}
                  </div>
                  <p className="shrink-0 text-sm font-medium">{item.isGift ? 'Free' : formatPrice(item.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-line pt-5">
              <Totals order={order} />
            </div>
          </section>

          <ParcelInfo shipment={order.shipment} className="order-3 lg:order-none" />

          <div className="order-3 grid gap-6 sm:grid-cols-2 lg:order-none">
            <section className="rounded-card border border-line bg-surface p-5 sm:p-6">
              <h3 className="font-sans text-base font-semibold">Delivery address</h3>
              <address className="mt-3 text-sm not-italic leading-relaxed text-ink-soft">
                <span className="block font-medium text-ink">{address.fullName}</span>
                {[address.addressLine1, address.addressLine2].filter(Boolean).join(', ')}
                <br />
                {address.city}, {address.state} {address.postalCode}
                <br />
                Mobile: {formatPhone(address.phone)}
              </address>
              {order.notes ? <p className="mt-3 text-sm text-ink-soft">Note: {order.notes}</p> : null}
            </section>

            <section className="rounded-card border border-line bg-surface p-5 sm:p-6">
              <h3 className="font-sans text-base font-semibold">Payment</h3>
              <p className="mt-3 text-sm">{PAYMENT_METHOD[order.paymentMethod]}</p>
              <p className="mt-1 text-sm text-ink-soft">{paymentLabel(order)}</p>
              {order.payment?.transactionId ? (
                <p className="mt-1 break-all text-xs text-muted">Reference {order.payment.transactionId}</p>
              ) : null}
              <InvoiceLink order={order} guest={guest} />
            </section>
          </div>

          <div className="order-3 empty:hidden lg:order-none">
            <ReturnsPanel order={order} guest={guest} />
          </div>

          <div className="order-3 empty:hidden lg:order-none">
            <WhatsAppUpdates order={order} />
          </div>

          <div className="order-3 empty:hidden lg:order-none">
            {order.actions.canCancel ? <CancelPanel order={order} /> : null}
          </div>
        </div>

        <section className="order-2 rounded-card border border-line bg-surface p-5 sm:p-6 lg:order-none">
          <h3 className="font-sans text-base font-semibold">Order status</h3>
          <div className="mt-5">
            <ExpectedDelivery estimate={order.expectedDelivery} />
            <OrderStatusTimeline status={order.orderStatus} history={order.statusHistory} returns={order.returns} />
          </div>
        </section>
      </div>

      <Modal
        open={Boolean(reviewing)}
        size="lg"
        title={reviewing?.review ? 'Edit your review' : 'Review your strap'}
        onClose={() => setReviewing(null)}
      >
        {reviewing ? (
          <ReviewForm
            orderId={order._id}
            item={reviewing.item}
            review={reviewing.review}
            onCancel={() => setReviewing(null)}
            onSaved={(_review, message) => {
              myReviews.refresh()
              toast.show(message)
              setReviewing(null)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}
