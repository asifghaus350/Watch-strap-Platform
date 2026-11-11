import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { orderApi } from '../../api/endpoints'
import OrderStatusTimeline from '../../components/account/OrderStatusTimeline'
import ExpectedDelivery from '../../components/account/ExpectedDelivery'
import ParcelInfo from '../../components/account/ParcelInfo'
import FormField from '../../components/common/FormField'
import Icon from '../../components/common/Icon'
import { Badge, Button, EmptyState } from '../../components/common/ui'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { guestOrderToken, readGuestOrders } from '../../utils/guestOrders'
import { thumbnail } from '../../utils/images'
import { ORDER_STATUS, PAYMENT_METHOD, formatDateTime, paymentLabel } from '../../utils/orders'
import OrderDetailPage from './account/OrderDetailPage'

/**
 * An order placed by guest checkout (D44), opened with the link this browser
 * kept. On another device (or after 30 days) the guest uses Track order.
 */
export function GuestOrderPage() {
  const { id } = useParams()
  const hasLink = Boolean(guestOrderToken(id))
  useDocumentTitle('Your order')

  return (
    <div className="container-page max-w-5xl py-10">
      {hasLink ? (
        <OrderDetailPage guest />
      ) : (
        <EmptyState
          title="This order opens in the browser it was placed in"
          text="Find it with your order number and the email or mobile number you used."
          action={<Button to="/track-order">Track an order</Button>}
        />
      )}
    </div>
  )
}

const ORDER_NUMBER = /^WS-?\d{6}-?\d{4,}$/i

/** "ws2610150042" → "WS-261015-0042" */
const tidyOrderNumber = (value) => {
  const compact = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  const match = /^WS(\d{6})(\d{4,})$/.exec(compact)
  return match ? `WS-${match[1]}-${match[2]}` : value.trim().toUpperCase()
}

function TrackedOrder({ order }) {
  const status = ORDER_STATUS[order.orderStatus]
  const ownLink = guestOrderToken(order._id)

  return (
    <section aria-label={`Order ${order.orderNumber}`} className="mt-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl">Order {order.orderNumber}</h2>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            Placed on {formatDateTime(order.createdAt)} · delivering to {order.shippingAddress.city}, {order.shippingAddress.state}
          </p>
        </div>
        {ownLink ? (
          <Button to={`/order/${order._id}`} variant="outline" size="sm">
            {order.actions.canPay ? 'Pay or manage this order' : 'Manage this order'}
          </Button>
        ) : null}
      </div>

      {/* Desktop: items and parcel on the left, the status alone on the right (as on the account order page). */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <div className="order-1 rounded-card border border-line bg-surface p-5 sm:p-6 lg:order-none">
            <h3 className="font-sans text-base font-semibold">Items</h3>
            <ul className="mt-4 divide-y divide-line">
              {order.items.map((item) => (
                <li key={`${item.variantId}-${item.isGift ? 'gift' : 'sale'}`} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-sand">
                    {item.image ? <img src={thumbnail(item.image)} alt="" className="size-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-muted">{[item.variantName, `Qty ${item.quantity}`].filter(Boolean).join(' · ')}</p>
                  </div>
                  <p className="shrink-0 text-sm font-medium">{item.isGift ? 'Free' : formatPrice(item.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-2 border-t border-line pt-5 text-sm">
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
              <div className="flex justify-between text-ink-soft">
                <dt>{PAYMENT_METHOD[order.paymentMethod]}</dt>
                <dd>{paymentLabel(order)}</dd>
              </div>
            </dl>
          </div>
          <ParcelInfo shipment={order.shipment} className="order-3 lg:order-none" />
        </div>

        <div className="order-2 rounded-card border border-line bg-surface p-5 sm:p-6 lg:order-none">
          <h3 className="font-sans text-base font-semibold">Order status</h3>
          <div className="mt-5">
            <ExpectedDelivery estimate={order.expectedDelivery} />
            <OrderStatusTimeline status={order.orderStatus} history={order.statusHistory} returns={order.returns} />
          </div>
        </div>
      </div>

      {!ownLink && order.isGuestOrder && order.actions.canPay ? (
        <p className="rounded-lg bg-cognac/10 px-4 py-3 text-sm text-cognac-dark">
          This order is waiting for its online payment. Pay from the browser you ordered in, or{' '}
          <Link to="/contact" className="font-medium underline underline-offset-2">
            contact us
          </Link>
          .
        </p>
      ) : null}
      <p className="text-sm text-muted">
        Need to change or cancel it?{' '}
        <Link to="/contact" className="font-medium text-ink underline underline-offset-2">
          Contact us
        </Link>{' '}
        with your order number.
      </p>
    </section>
  )
}

/** "Track order": an order's progress by its number and the email or mobile number used for it. */
export function TrackOrderPage() {
  useDocumentTitle('Track your order')
  const [params] = useSearchParams()
  // The latest guest order placed in this browser fills in its number.
  const [orderNumber, setOrderNumber] = useState(() => params.get('order') || readGuestOrders()[0]?.orderNumber || '')
  const [contact, setContact] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [order, setOrder] = useState(null)

  const submit = async (event) => {
    event.preventDefault()
    const number = tidyOrderNumber(orderNumber)
    const nextErrors = {}
    if (!ORDER_NUMBER.test(number)) nextErrors.orderNumber = 'Order numbers look like WS-261015-0042'
    if (contact.trim().length < 5) nextErrors.contact = 'Enter the email or mobile number used for the order'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setBusy(true)
    setOrder(null)
    try {
      const { data } = await orderApi.track({ orderNumber: number, contact: contact.trim() })
      setOrderNumber(number)
      setOrder(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container-page max-w-5xl py-10">
      <h1 className="text-3xl sm:text-4xl">Track your order</h1>
      <p className="mt-2 max-w-xl text-ink-soft">
        Enter your order number (in your confirmation, like WS-261015-0042) and the email or mobile number you ordered with.
      </p>

      <form onSubmit={submit} noValidate className="mt-6 grid gap-4 rounded-card border border-line bg-surface p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:p-6">
        <FormField
          id="trackOrderNumber"
          label="Order number"
          autoComplete="off"
          maxLength={30}
          value={orderNumber}
          onChange={(event) => {
            setOrderNumber(event.target.value)
            setFormError('')
          }}
          error={errors.orderNumber}
        />
        <FormField
          id="trackContact"
          label="Email or mobile number"
          autoComplete="email"
          maxLength={254}
          value={contact}
          onChange={(event) => {
            setContact(event.target.value)
            setFormError('')
          }}
          error={errors.contact}
        />
        <Button type="submit" size="lg" loading={busy} className="sm:mt-7">
          <Icon name="truck" className="size-4" />
          Track
        </Button>
        {formError ? (
          <p role="alert" className="text-sm text-sale sm:col-span-3">
            {formError}
          </p>
        ) : null}
      </form>

      {order ? <TrackedOrder order={order} /> : null}

      <p className="mt-8 text-sm text-muted">
        Have an account?{' '}
        <Link to="/account/orders" className="font-medium text-ink underline underline-offset-2">
          See all your orders
        </Link>
      </p>
    </div>
  )
}
