import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { orderApi } from '../../api/endpoints'
import AddressForm from '../../components/account/AddressForm'
import FormField from '../../components/common/FormField'
import { GiftLine, PromotionHints, PromotionRows } from '../../components/cart/Promotions'
import WhatsAppOptIn from '../../components/checkout/WhatsAppOptIn'
import Icon from '../../components/common/Icon'
import { Button, EmptyState, ErrorState, Skeleton, Spinner } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useAddresses } from '../../hooks/useAddresses'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useSettings } from '../../hooks/useSettings'
import { formatPrice, pluralize } from '../../utils/format'
import { newCheckoutKey } from '../../utils/orders'
import { rememberGuestOrder } from '../../utils/guestOrders'
import { normalizePhone } from '../../utils/validators'
import { thumbnail } from '../../utils/images'
import { holdKey } from '../../utils/holdKey'
import { DEFAULT_SETTINGS } from '../../config/site'
import { couponOfferText, useCouponOffers } from '../../hooks/useCouponOffers'
import { onlinePaymentOf } from '../../utils/payment'

const PAYMENT_OPTIONS = [
  {
    value: 'cod',
    icon: 'cash',
    title: 'Cash on delivery',
    text: 'Pay the courier in cash or by UPI when your order arrives.',
  },
  {
    value: 'mock',
    icon: 'card',
    title: 'Pay online',
    text: 'UPI, card or net banking. This demo store uses a simulated payment page; no money is charged.',
  },
]

/** The online option's line, by what the server has set up (D42). */
const ONLINE_TEXT = {
  razorpay: 'UPI, card, net banking or wallet, paid securely through Razorpay.',
  demo: PAYMENT_OPTIONS[1].text,
}
const ONLINE_OFF = 'Not available yet. Please choose cash on delivery.'

function Section({ step, title, children, action }) {
  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-3 font-sans text-lg font-semibold">
          <span className="flex size-7 items-center justify-center rounded-full bg-ink text-sm text-paper">{step}</span>
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

function RadioCard({ name, value, checked, onChange, disabled = false, children }) {
  return (
    <label
      className={`flex gap-3 rounded-lg border p-4 transition ${
        disabled ? 'cursor-not-allowed border-line opacity-70' : checked ? 'cursor-pointer border-ink bg-paper ring-1 ring-ink' : 'cursor-pointer border-line hover:border-ink/40'
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="mt-1 size-4 shrink-0 accent-ink"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}

function AddressStep({ addresses, selectedId, onSelect, formHandle }) {
  const { items, isLoading, isError, error, save } = addresses
  const [adding, setAdding] = useState(false)

  const addAddress = async (values) => {
    const { data } = await save(null, values)
    onSelect(data._id)
    setAdding(false)
    return data
  }

  const showForm = adding || (!isLoading && !isError && items.length === 0)

  return (
    <Section
      step={1}
      title="Delivery address"
      action={
        !showForm && items.length ? (
          <button type="button" onClick={() => setAdding(true)} className="text-sm font-medium underline underline-offset-2">
            Add new
          </button>
        ) : null
      }
    >
      {isError ? (
        <ErrorState error={error} />
      ) : isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : showForm ? (
        <AddressForm handle={formHandle} onSubmit={addAddress} onCancel={items.length ? () => setAdding(false) : undefined} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((address) => (
            <RadioCard
              key={address._id}
              name="address"
              value={address._id}
              checked={selectedId === address._id}
              onChange={() => onSelect(address._id)}
            >
              <span className="block font-medium">{address.fullName}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
                {[address.addressLine1, address.addressLine2].filter(Boolean).join(', ')}
                <br />
                {address.city}, {address.state} {address.postalCode}
                <br />
                Mobile: {address.phone}
              </span>
            </RadioCard>
          ))}
        </div>
      )}
    </Section>
  )
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Guest checkout (D44): an email and the delivery address, nothing saved to an account. */
function GuestDetailsStep({ email, onEmailChange, emailError, formHandle, onPhoneChange }) {
  return (
    <Section step={1} title="Contact and delivery">
      <p className="rounded-lg bg-sand px-4 py-3 text-sm text-ink-soft">
        You are checking out as a guest.{' '}
        <Link to="/login" state={{ from: '/checkout' }} className="font-medium text-ink underline underline-offset-2">
          Sign in
        </Link>{' '}
        to use saved addresses and keep the order in your account.
      </p>
      <div className="mt-5">
        <FormField
          id="guestEmail"
          label="Email"
          type="email"
          autoComplete="email"
          maxLength={254}
          hint="For your order confirmation and to track the order"
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          error={emailError}
        />
      </div>
      {/* The mobile number is read as it is typed, for the WhatsApp box below. */}
      <div className="mt-4" onChange={(event) => event.target.id === 'phone' && onPhoneChange(event.target.value)}>
        <AddressForm embedded handle={formHandle} onSubmit={(values) => values} />
      </div>
    </Section>
  )
}

/**
 * Cash on delivery stops above the store's limit (M11 Part 4: ₹15,000);
 * the option stays on screen, switched off, saying why.
 */
function PaymentStep({ method, onChange, notes, onNotesChange, codBlocked, onlineOff, onlineText, children }) {
  return (
    <Section step={2} title="Payment">
      <div className="space-y-3">
        {PAYMENT_OPTIONS.map((option) => {
          const off = option.value === 'cod' ? Boolean(codBlocked) : onlineOff
          return (
            <RadioCard
              key={option.value}
              name="paymentMethod"
              value={option.value}
              checked={method === option.value}
              disabled={off}
              onChange={() => onChange(option.value)}
            >
              <span className="flex items-center gap-2 font-medium">
                <Icon name={option.icon} className="size-5 text-cognac" />
                {option.title}
              </span>
              <span className="mt-1 block text-sm text-ink-soft">
                {option.value === 'cod' ? (off ? codBlocked : option.text) : off ? ONLINE_OFF : onlineText || option.text}
              </span>
            </RadioCard>
          )
        })}
      </div>

      <label htmlFor="notes" className="mt-6 block text-sm font-medium">
        Delivery instructions (optional)
      </label>
      <textarea
        id="notes"
        rows={2}
        maxLength={300}
        value={notes}
        onChange={(event) => onNotesChange(event.target.value)}
        placeholder="e.g. Call before delivery, leave with the security desk"
        className="mt-1.5 w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm focus:border-ink focus:outline-none"
      />
      {children}
    </Section>
  )
}

function CouponBox({ applied, onApply, onRemove }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const apply = async (event) => {
    event.preventDefault()
    if (!code.trim()) return setError('Enter a coupon code')

    setBusy(true)
    setError('')
    try {
      await onApply(code.trim().toUpperCase())
      setCode('')
    } catch (applyError) {
      setError(applyError.message)
    } finally {
      setBusy(false)
    }
  }

  if (applied) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-forest/30 bg-forest-soft/50 px-3 py-2.5 text-sm">
        <span className="flex min-w-0 items-center gap-2 text-forest">
          <Icon name="tag" className="size-4 shrink-0" />
          <span className="min-w-0">
            <strong>{applied.code}</strong>
            {applied.description ? <span className="block truncate text-xs">{applied.description}</span> : null}
          </span>
        </span>
        <button type="button" onClick={onRemove} className="shrink-0 text-xs font-medium underline underline-offset-2">
          Remove
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={apply} noValidate>
      <label htmlFor="coupon" className="block text-sm font-medium">
        Coupon code
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="coupon"
          value={code}
          onChange={(event) => {
            setCode(event.target.value)
            setError('')
          }}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'coupon-error' : undefined}
          className={`h-10 min-w-0 flex-1 rounded-lg border bg-surface px-3 text-sm uppercase placeholder:normal-case focus:outline-none ${
            error ? 'border-sale' : 'border-line focus:border-ink'
          }`}
          placeholder="e.g. FLAT200"
        />
        <Button type="submit" size="sm" variant="outline" loading={busy} className="h-10">
          Apply
        </Button>
      </div>
      {error ? (
        <p id="coupon-error" className="mt-1.5 text-sm text-sale">
          {error}
        </p>
      ) : null}
    </form>
  )
}

/**
 * Coupons the store shows on the site that fit this cart (straps, watches
 * or both), each applied with one click. A coupon whose minimum the cart
 * has not reached says how much more it needs, and its button waits.
 */
function AvailableCoupons({ items, onApply }) {
  const { data: coupons = [] } = useCouponOffers()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const kinds = new Set(items.filter((line) => !line.issue).map((line) => (line.kind === 'watch' ? 'watches' : 'straps')))
  const subtotalFor = (appliesTo) =>
    items
      .filter((line) => !line.issue && (appliesTo === 'both' || (line.kind === 'watch' ? 'watches' : 'straps') === appliesTo))
      .reduce((sum, line) => sum + (line.lineTotal || 0), 0)
  const fitting = coupons.filter((coupon) => coupon.appliesTo === 'both' || kinds.has(coupon.appliesTo))
  if (!fitting.length) return null

  const apply = async (code) => {
    setBusy(code)
    setError('')
    try {
      await onApply(code)
    } catch (applyError) {
      setError(applyError.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Available offers</p>
      <ul className="mt-2 space-y-2">
        {fitting.map((coupon) => {
          const short = (coupon.minimumOrderValue || 0) - subtotalFor(coupon.appliesTo)
          return (
            <li key={coupon._id} className="flex items-center gap-3 rounded-lg border border-dashed border-line px-3 py-2.5">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-mono text-xs font-semibold tracking-wide">{coupon.code}</p>
                <p className="text-ink-soft">{couponOfferText(coupon)}</p>
                {short > 0 ? <p className="text-xs text-cognac">Add {formatPrice(short)} more to use it</p> : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={short > 0 || Boolean(busy)}
                loading={busy === coupon.code}
                onClick={() => apply(coupon.code)}
                aria-label={`Apply ${coupon.code}`}
              >
                Apply
              </Button>
            </li>
          )
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-sale">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function OrderSummary({ quote, onApplyCoupon, onRemoveCoupon, children }) {
  const { items, summary } = quote

  return (
    <aside className="rounded-card border border-line bg-surface p-6 lg:sticky lg:top-44">
      <h2 className="font-sans text-lg font-semibold">Order summary</h2>

      <ul className="mt-4 max-h-72 space-y-4 overflow-y-auto pr-1">
        {items.map((line) => (
          <li key={line.variantId} className="flex gap-3 text-sm">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-sand">
              {line.image ? <img src={thumbnail(line.image)} alt="" className="size-full object-cover" /> : null}
              <span className="absolute -right-0 -top-0 flex size-5 items-center justify-center rounded-bl-md bg-ink text-[11px] text-paper">
                {line.quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{line.product?.name}</p>
              <p className="text-xs text-muted">{[line.color?.name, line.size].filter(Boolean).join(' · ')}</p>
              {line.issue ? <p className="mt-0.5 text-xs text-sale">Needs attention in your cart</p> : null}
            </div>
            <p className="shrink-0">{line.issue ? '—' : formatPrice(line.lineTotal)}</p>
          </li>
        ))}
        {quote.gift ? (
          <li>
            <GiftLine gift={quote.gift} compact />
          </li>
        ) : null}
      </ul>

      <PromotionHints hints={summary.promotionHints} />

      <div className="mt-5 border-t border-line pt-5">
        <CouponBox applied={summary.coupon} onApply={onApplyCoupon} onRemove={onRemoveCoupon} />
        {summary.coupon ? null : <AvailableCoupons items={items} onApply={onApplyCoupon} />}
      </div>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-soft">Subtotal ({pluralize(summary.itemCount, 'item')})</dt>
          <dd>{formatPrice(summary.subtotal)}</dd>
        </div>
        <PromotionRows summary={summary} />
        {summary.discount > 0 ? (
          <div className="flex justify-between text-forest">
            <dt>Coupon discount</dt>
            <dd>−{formatPrice(summary.discount)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between">
          <dt className="text-ink-soft">Delivery</dt>
          <dd>{summary.shipping === 0 ? 'Free' : formatPrice(summary.shipping)}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(summary.total)}</dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

      {children}
    </aside>
  )
}

export default function CheckoutPage() {
  useDocumentTitle('Checkout')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { user, status, isAuthenticated } = useAuth()
  const isGuest = status === 'guest'
  const addresses = useAddresses()
  const cart = useCart()
  // Known to be empty: no need to ask the server for prices.
  const cartIsEmpty = !cart.isLoading && !cart.isError && cart.cart.items.length === 0
  const [chosenAddressId, setAddressId] = useState(null)
  // The customer's choice, or else their default address.
  const addressId =
    addresses.items.find((address) => address._id === chosenAddressId)?._id ??
    (addresses.items.find((address) => address.isDefault) || addresses.items[0])?._id ??
    null
  const [chosenPayment, setPaymentMethod] = useState('cod')
  const [notes, setNotes] = useState('')
  // WhatsApp updates: the customer's last choice until they tick or untick the box.
  const settings = useSettings()
  const [whatsappChoice, setWhatsappChoice] = useState(null)
  const whatsapp = whatsappChoice ?? Boolean(user?.whatsappUpdates)
  const offerWhatsApp = Boolean(settings.features?.whatsappUpdates)
  const [couponCode, setCouponCode] = useState(null)
  const [placing, setPlacing] = useState(false)
  const [placeError, setPlaceError] = useState('')
  // Guest checkout: the email, and the mobile number typed (for the WhatsApp box).
  const [guestEmail, setGuestEmail] = useState('')
  const [guestEmailError, setGuestEmailError] = useState('')
  const [guestPhone, setGuestPhone] = useState('')

  // One key per visit to this page: if the network drops after the order
  // was created, pressing the button again returns that same order.
  const checkoutKey = useRef(newCheckoutKey())
  // Set while the address form is open, so placing the order can save it first.
  const addressForm = useRef(null)

  // An account prices its server cart; a guest sends the browser cart.
  const fetchQuote = (code) => (isAuthenticated ? orderApi.quote(code) : orderApi.guestQuote({ items: cart.guestItems, couponCode: code || undefined }))
  const quoteKey = (code) => ['checkoutQuote', code, isAuthenticated ? 'account' : cart.guestItems]

  const quote = useQuery({
    queryKey: quoteKey(couponCode),
    queryFn: async () => {
      try {
        return (await fetchQuote(couponCode)).data
      } catch (error) {
        if (!couponCode || error.status !== 400 || error.message === 'Your cart is empty') throw error
        // The coupon stopped applying (expired, limit reached, cart changed):
        // price without it so checkout can continue, and say why.
        return { ...(await fetchQuote()).data, couponDropped: error.message }
      }
    },
    staleTime: 0,
    enabled: status !== 'loading' && !cart.isLoading && !cart.isError && !cartIsEmpty,
  })

  // The coupon that is actually applied to the prices shown.
  const appliedCoupon = quote.data?.summary.coupon || null

  // Cash on delivery up to the store's limit (M11 Part 4); above it, online only.
  const total = quote.data?.summary.total ?? 0
  const codLimit = settings.codLimit ?? DEFAULT_SETTINGS.codLimit
  const codBlocked = !codLimit
    ? 'Not available right now. Please pay online.'
    : total > codLimit
      ? `Available on orders up to ${formatPrice(codLimit)}. Please pay online for this order.`
      : null
  // Online payment as the server has it: Razorpay, the demo page, or off (production without keys).
  const onlineMode = onlinePaymentOf(settings)
  const onlineOff = !onlineMode
  const paymentMethod = onlineOff ? 'cod' : codBlocked && chosenPayment === 'cod' ? 'mock' : chosenPayment
  // Neither way to pay works for this order: say so instead of letting it fail.
  const cannotPay = onlineOff && Boolean(codBlocked)

  // Vintage pieces are held for this shopper while they check out (M11 Part 4).
  const vintageIds = (quote.data?.items || []).filter((line) => line.condition === 'vintage').map((line) => line.variantId).join(',')
  const guestHoldKey = isAuthenticated ? undefined : holdKey()
  const hold = useQuery({
    queryKey: ['checkoutHold', vintageIds, guestHoldKey ?? 'account'],
    queryFn: () =>
      orderApi.hold({ items: vintageIds.split(',').map((variantId) => ({ variantId })), ...(guestHoldKey ? { holdKey: guestHoldKey } : {}) }).then((envelope) => envelope.data),
    enabled: Boolean(vintageIds),
    staleTime: 0,
    retry: false,
  })
  useEffect(() => {
    if (!vintageIds) return undefined
    // Leaving checkout lets the piece go for others.
    return () => {
      orderApi.releaseHold(guestHoldKey).catch(() => {})
    }
  }, [vintageIds, guestHoldKey])

  const applyCoupon = async (code) => {
    const { data } = await fetchQuote(code)
    queryClient.setQueryData(quoteKey(data.summary.coupon.code), data)
    setCouponCode(data.summary.coupon.code)
  }

  /** Guest checkout: no account, so the address goes with the order and the browser keeps the order's link. */
  const placeGuestOrder = async () => {
    const email = guestEmail.trim()
    const emailProblem = !email ? 'Enter your email' : EMAIL_PATTERN.test(email) ? '' : 'Enter a valid email address'
    setGuestEmailError(emailProblem)
    const address = await addressForm.current?.save()
    if (emailProblem || !address) return setPlaceError('Check your contact and delivery details above')

    setPlacing(true)
    try {
      const { fullName, phone, addressLine1, addressLine2, city, state, postalCode } = address
      const {
        data: { order, guestToken },
      } = await orderApi.placeGuest(
        {
          ...{ fullName, phone, addressLine1, addressLine2, city, state, postalCode },
          email,
          items: cart.guestItems,
          paymentMethod,
          couponCode: appliedCoupon?.code,
          notes: notes.trim() || undefined,
          whatsappUpdates: offerWhatsApp ? whatsapp : undefined,
          holdKey: holdKey(),
        },
        checkoutKey.current
      )

      rememberGuestOrder({ id: order._id, orderNumber: order.orderNumber, token: guestToken })
      cart.clearGuestCart()
      queryClient.setQueryData(['order', order._id], order)
      queryClient.removeQueries({ queryKey: ['checkoutQuote'] })

      navigate(
        order.paymentMethod === 'mock' && order.paymentStatus !== 'paid' ? `/checkout/pay/${order._id}` : `/order/${order._id}?placed=1`,
        { replace: true }
      )
    } catch (error) {
      if (error.fieldErrors?.email) setGuestEmailError(error.fieldErrors.email)
      setPlaceError(error.message)
      if (error.status === 409 || error.status === 400) quote.refetch()
      setPlacing(false)
    }
  }

  const placeOrder = async () => {
    setPlaceError('')
    if (isGuest) return placeGuestOrder()
    let deliverTo = addressId

    // The customer typed an address but did not press "Save address": save it now.
    if (addressForm.current) {
      setPlacing(true)
      const saved = await addressForm.current.save()
      setPlacing(false)
      if (!saved) return setPlaceError('Check the delivery address above')
      deliverTo = saved._id
    }
    if (!deliverTo) return setPlaceError('Choose a delivery address')

    setPlacing(true)
    try {
      const { data: order } = await orderApi.place(
        {
          addressId: deliverTo,
          paymentMethod,
          couponCode: appliedCoupon?.code,
          notes: notes.trim() || undefined,
          whatsappUpdates: offerWhatsApp ? whatsapp : undefined,
        },
        checkoutKey.current
      )

      queryClient.invalidateQueries({ queryKey: ['cart'] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.setQueryData(['order', order._id], order)
      queryClient.removeQueries({ queryKey: ['checkoutQuote'] })

      navigate(
        order.paymentMethod === 'mock' && order.paymentStatus !== 'paid'
          ? `/checkout/pay/${order._id}`
          : `/account/orders/${order._id}?placed=1`,
        { replace: true }
      )
    } catch (error) {
      setPlaceError(error.message)
      // The cart or coupon may have changed; show the current prices.
      if (error.status === 409 || error.status === 400) quote.refetch()
      setPlacing(false)
    }
  }

  if (status === 'loading') {
    return (
      <div className="flex justify-center py-24 text-muted">
        <Spinner />
      </div>
    )
  }

  if (cartIsEmpty || (quote.isError && quote.error?.message === 'Your cart is empty')) {
    return (
      <div className="container-page py-10">
        <h1 className="mb-8 text-3xl sm:text-4xl">Checkout</h1>
        <EmptyState
          title="Your cart is empty"
          text="Add a strap to your cart before checking out."
          action={<Button to="/shop">Shop straps</Button>}
        />
      </div>
    )
  }

  return (
    <div className="container-page py-10">
      <Link to="/cart" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <Icon name="chevronLeft" className="size-4" />
        Back to cart
      </Link>
      <h1 className="mt-2 text-3xl sm:text-4xl">Checkout</h1>

      {cart.isError || quote.isError ? (
        <div className="mt-8">
          <ErrorState
            error={cart.isError ? cart.error : quote.error}
            onRetry={cart.isError ? cart.refetch : quote.refetch}
          />
        </div>
      ) : !quote.data ? (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="space-y-6">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <Skeleton className="h-96 w-full" />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
          <div className="space-y-6">
            {isGuest ? (
              <GuestDetailsStep
                email={guestEmail}
                onEmailChange={(value) => {
                  setGuestEmail(value)
                  setGuestEmailError('')
                }}
                emailError={guestEmailError}
                formHandle={addressForm}
                onPhoneChange={setGuestPhone}
              />
            ) : (
              <AddressStep addresses={addresses} selectedId={addressId} onSelect={setAddressId} formHandle={addressForm} />
            )}
            <PaymentStep
              method={paymentMethod}
              onChange={setPaymentMethod}
              notes={notes}
              onNotesChange={setNotes}
              codBlocked={codBlocked}
              onlineOff={onlineOff}
              onlineText={ONLINE_TEXT[onlineMode]}
            >
              {offerWhatsApp ? (
                <WhatsAppOptIn
                  checked={whatsapp}
                  onChange={setWhatsappChoice}
                  phone={isGuest ? (/^[6-9]\d{9}$/.test(normalizePhone(guestPhone)) ? normalizePhone(guestPhone) : undefined) : addresses.items.find((address) => address._id === addressId)?.phone}
                />
              ) : null}
            </PaymentStep>
          </div>

          <OrderSummary quote={quote.data} onApplyCoupon={applyCoupon} onRemoveCoupon={() => setCouponCode(null)}>
            {quote.data.couponDropped ? (
              <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
                Coupon {couponCode} was removed: {quote.data.couponDropped}
              </p>
            ) : null}
            {quote.data.summary.hasIssues ? (
              <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
                Some items are no longer available in that quantity.{' '}
                <Link to="/cart" className="font-medium underline underline-offset-2">
                  Review your cart
                </Link>
              </p>
            ) : null}
            {hold.data?.holds.length ? (
              <p className="mt-5 flex gap-2 rounded-lg bg-forest-soft/60 px-3 py-2.5 text-sm text-forest">
                <Icon name="clock" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {hold.data.holds.map((item) => item.productName).join(', ')} {hold.data.holds.length === 1 ? 'is' : 'are'} held for you for {hold.data.minutes} minutes while you
                  check out.
                </span>
              </p>
            ) : null}
            {hold.data?.reserved.length ? (
              <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
                {hold.data.reserved.map((item) => item.productName).join(', ')}: another shopper is checking out with this one-of-a-kind piece. It comes back if they do not buy it within a few
                minutes.
              </p>
            ) : null}
            {cannotPay ? (
              <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
                This order is above the cash on delivery limit, and online payment is not available yet. Please contact us to place it.
              </p>
            ) : null}
            {placeError ? (
              <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
                {placeError}
              </p>
            ) : null}
            <Button
              size="lg"
              variant="accent"
              className="mt-6 w-full"
              loading={placing}
              disabled={quote.data.summary.hasIssues || quote.isFetching || addresses.isLoading || cannotPay}
              onClick={placeOrder}
            >
              {paymentMethod === 'mock'
                ? `Continue to payment · ${formatPrice(quote.data.summary.total)}`
                : `Place order · ${formatPrice(quote.data.summary.total)}`}
            </Button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
              <Icon name="shield" className="size-4" />
              You can cancel until your order is packed.
            </p>
          </OrderSummary>
        </div>
      )}
    </div>
  )
}
