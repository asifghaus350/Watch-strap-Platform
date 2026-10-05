import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'

import { paymentApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useSettings } from '../../hooks/useSettings'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useOrder } from '../../hooks/useOrders'
import { formatPrice } from '../../utils/format'

const METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'netbanking', label: 'Net banking' },
]

/**
 * Stands in for an online payment gateway (such as Razorpay) in this demo
 * store. It runs the same create → pay → verify steps against the API, and
 * lets you choose whether the payment succeeds or fails.
 */
export default function MockPaymentPage() {
  useDocumentTitle('Payment')
  const { storeName } = useSettings()
  const { orderId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: order, isLoading, isError, error, refetch } = useOrder(orderId)

  const [method, setMethod] = useState('upi')
  const [busy, setBusy] = useState(null) // 'success' | 'failure'
  const [message, setMessage] = useState('')

  const pay = async (outcome) => {
    setBusy(outcome)
    setMessage('')
    try {
      const { data: attempt } = await paymentApi.create(orderId)
      const { data: result } = await paymentApi.verify({
        paymentId: attempt.paymentId,
        providerOrderId: attempt.providerOrderId,
        outcome,
      })

      queryClient.invalidateQueries({ queryKey: ['order', orderId] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })

      if (result.payment.status === 'paid') {
        navigate(`/account/orders/${orderId}?placed=1`, { replace: true })
        return
      }

      setMessage('Your bank declined the payment. Nothing was charged. Try again, or pay later from My orders.')
    } catch (payError) {
      setMessage(payError.message)
    }
    setBusy(null)
  }

  if (isError) {
    return (
      <div className="container-page py-10">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="container-page max-w-lg py-10">
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  // Nothing to pay here: a COD order, an already paid one, or a cancelled one.
  if (!order.actions.canPay) return <Navigate to={`/account/orders/${orderId}`} replace />

  return (
    <div className="container-page max-w-lg py-10">
      <p className="rounded-lg bg-cognac/10 px-4 py-3 text-sm text-cognac-dark">
        <strong>Demo payment page.</strong> No real payment is taken. Choose whether the payment succeeds or fails.
      </p>

      <div className="mt-6 overflow-hidden rounded-card border border-line bg-surface shadow-sm">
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
          <Button
            variant="outline"
            className="mt-3 w-full"
            loading={busy === 'failure'}
            disabled={Boolean(busy)}
            onClick={() => pay('failure')}
          >
            Simulate a failed payment
          </Button>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-muted">
        Your order is saved.{' '}
        <Link to={`/account/orders/${orderId}`} className="font-medium text-ink underline underline-offset-2">
          Pay later from My orders
        </Link>
      </p>
    </div>
  )
}
