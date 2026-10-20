import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'

import { paymentApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useSettings } from '../../hooks/useSettings'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useOrder } from '../../hooks/useOrders'
import { useAuth } from '../../context/AuthContext'
import { formatPrice } from '../../utils/format'
import { guestOrderToken } from '../../utils/guestOrders'
import { payWithRazorpay } from '../../utils/razorpay'

const METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'netbanking', label: 'Net banking' },
]

/**
 * The online payment step: create → pay → verify against the API.
 * With Razorpay on the server (D42) it opens Razorpay's checkout; without
 * it (development), a simulated page lets you choose whether the payment
 * succeeds or fails.
 */
export default function MockPaymentPage() {
  useDocumentTitle('Payment')
  const { storeName, features } = useSettings()
  const live = features?.onlinePayment === 'razorpay'
  const { orderId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { status } = useAuth()
  // A guest checkout's order (D44) opens with the link this browser kept.
  const guest = Boolean(guestOrderToken(orderId))
  const orderPage = guest ? `/order/${orderId}` : `/account/orders/${orderId}`
  const { data: order, isLoading, isError, error, refetch } = useOrder(guest || status === 'authenticated' ? orderId : null)

  const [method, setMethod] = useState('upi')
  const [busy, setBusy] = useState(null) // 'success' | 'failure'
  const [message, setMessage] = useState('')
  // Set once paid: while the order page loads, this page stays on screen and
  // must not redirect to the order without its thank-you note.
  const [leaving, setLeaving] = useState(false)

  const pay = async (outcome) => {
    setBusy(outcome)
    setMessage('')
    try {
      const { data: attempt } = await paymentApi.create(orderId)
      let gateway = {}
      if (attempt.provider === 'razorpay') {
        gateway = await payWithRazorpay({ attempt, storeName, description: `Order ${attempt.orderNumber}` })
        // Closed without paying: the order waits, nothing to report.
        if (!gateway) {
          setBusy(null)
          return
        }
      }
      const { data: result } = await paymentApi.verify(
        {
          paymentId: attempt.paymentId,
          providerOrderId: attempt.providerOrderId,
          outcome,
          ...gateway,
        },
        orderId
      )

      if (result.payment.status === 'paid') {
        setLeaving(true)
        navigate(`${orderPage}?placed=1`, { replace: true })
        queryClient.invalidateQueries({ queryKey: ['order', orderId] })
        queryClient.invalidateQueries({ queryKey: ['orders'] })
        return
      }

      queryClient.invalidateQueries({ queryKey: ['order', orderId] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })

      setMessage(`Your bank declined the payment. Nothing was charged. Try again, or pay later from ${guest ? 'your order page' : 'My orders'}.`)
    } catch (payError) {
      setMessage(payError.message)
    }
    setBusy(null)
  }

  if (!guest && status === 'guest') return <Navigate to="/login" replace state={{ from: `/checkout/pay/${orderId}` }} />

  if (isError) {
    return (
      <div className="container-page py-10">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }

  if (isLoading || status === 'loading') {
    return (
      <div className="container-page max-w-lg py-10">
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  // Nothing to pay here: a COD order, an already paid one, or a cancelled one.
  if (!order.actions.canPay) return leaving ? null : <Navigate to={orderPage} replace />

  return (
    <div className="container-page max-w-lg py-10">
      {live ? null : (
        <p className="mb-6 rounded-lg bg-cognac/10 px-4 py-3 text-sm text-cognac-dark">
          <strong>Demo payment page.</strong> No real payment is taken. Choose whether the payment succeeds or fails.
        </p>
      )}

      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-sm">
        <div className="flex items-center justify-between gap-4 bg-ink px-6 py-5 text-paper">
          <div>
            <p className="text-xs uppercase tracking-wider text-paper/60">Paying {storeName}</p>
            <p className="mt-1 font-display text-3xl">{formatPrice(order.total)}</p>
          </div>
          <Icon name="shield" className="size-8 text-paper/70" />
        </div>

        <div className="p-6">
          <p className="text-sm text-muted">
            Order <span className="font-medium text-ink">{order.orderNumber}</span>
          </p>

          {live ? (
            <p className="mt-5 text-sm text-ink-soft">
              Pay by UPI, card, net banking or wallet in Razorpay's secure window. We never see your card details.
            </p>
          ) : (
          <fieldset className="mt-5">
            <legend className="text-sm font-medium">Pay with</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {METHODS.map((option) => (
                <label
                  key={option.value}
                  className={`cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm transition ${
                    method === option.value ? 'border-ink bg-paper font-medium ring-1 ring-ink' : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    name="method"
                    value={option.value}
                    checked={method === option.value}
                    onChange={() => setMethod(option.value)}
                    className="sr-only"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          )}

          {message ? (
            <p role="alert" className="mt-5 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
              {message}
            </p>
          ) : null}

          <Button
            size="lg"
            variant="accent"
            className="mt-6 w-full"
            loading={busy === 'success'}
            disabled={Boolean(busy)}
            onClick={() => pay('success')}
          >
            Pay {formatPrice(order.total)}
          </Button>
          {live ? null : (
            <Button
              variant="outline"
              className="mt-3 w-full"
              loading={busy === 'failure'}
              disabled={Boolean(busy)}
              onClick={() => pay('failure')}
            >
              Simulate a failed payment
            </Button>
          )}
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-muted">
        Your order is saved.{' '}
        <Link to={orderPage} className="font-medium text-ink underline underline-offset-2">
          {guest ? 'Pay later from your order page' : 'Pay later from My orders'}
        </Link>
      </p>
    </div>
  )
}
