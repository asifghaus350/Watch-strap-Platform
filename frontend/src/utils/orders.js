/** Customer-facing words and badge tones for order and payment states. */
export const ORDER_STATUS = {
  pending: { label: 'Placed', tone: 'muted' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  processing: { label: 'Being packed', tone: 'info' },
  shipped: { label: 'Shipped', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'new' },
  cancelled: { label: 'Cancelled', tone: 'sale' },
  returned: { label: 'Returned', tone: 'sale' },
}

export const PAYMENT_STATUS = {
  pending: 'Payment pending',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
}

/** The payment line for an order: a cancelled unpaid order owes nothing. */
export const paymentLabel = (order) =>
  order.orderStatus === 'cancelled' && order.paymentStatus !== 'refunded' && order.paymentStatus !== 'paid'
    ? 'No payment taken'
    : PAYMENT_STATUS[order.paymentStatus]

export const PAYMENT_METHOD = {
  cod: 'Cash on delivery',
  mock: 'Online payment (demo)',
}

// The happy path an order moves along, for the status timeline.
/** Order updates sent on WhatsApp. */
export const WHATSAPP_EVENT = {
  placed: 'Order placed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Return received',
}

export const UPDATE_CHANNEL = { whatsapp: 'WhatsApp', email: 'Email', sms: 'SMS' }

/** "Not sent: email is not set up" for the channel of an update. */
export const updateStatus = (update) =>
  update.status === 'skipped' ? `Not sent: ${UPDATE_CHANNEL[update.channel] ?? 'WhatsApp'} is not set up` : WHATSAPP_STATUS[update.status]

export const WHATSAPP_STATUS = {
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Not delivered',
  logged: 'Test mode (not sent)',
  skipped: 'Not sent: WhatsApp is not set up',
}

export const ORDER_STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered']

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const dateOnly = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

/** "30 Sept 2026, 7:15 pm" */
export const formatDateTime = (value) => (value ? dateTime.format(new Date(value)) : '')

/** "30 Sept 2026" */
export const formatDate = (value) => (value ? dateOnly.format(new Date(value)) : '')

/** A key that identifies one checkout attempt (see the Idempotency-Key header). */
export const newCheckoutKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
