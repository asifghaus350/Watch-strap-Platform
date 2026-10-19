import { useState } from 'react'

import { deliveryApi } from '../../api/endpoints'
import { shortDay } from '../../utils/watches'
import Icon from '../common/Icon'

/** The PIN typed last time, kept in this browser. */
const PIN_KEY = 'ws_pin'

const readPin = () => {
  try {
    return localStorage.getItem(PIN_KEY) || ''
  } catch {
    return ''
  }
}

/**
 * "Check delivery" by PIN code (M11 Part 3): when the order leaves and
 * when it arrives, from the store's delivery rules.
 */
export default function DeliveryCheck() {
  const [pin, setPin] = useState(readPin)
  const [estimate, setEstimate] = useState(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  const check = async (event) => {
    event.preventDefault()
    const code = pin.trim()
    if (!/^[1-8]\d{5}$/.test(code)) {
      setEstimate(null)
      setError('Enter a valid 6-digit PIN code')
      return
    }
    setChecking(true)
    setError('')
    try {
      const { data } = await deliveryApi.estimate(code)
      setEstimate(data)
      try {
        localStorage.setItem(PIN_KEY, code)
      } catch {
        // Private mode: nothing to remember.
      }
    } catch (failure) {
      setEstimate(null)
      setError(failure.message)
    } finally {
      setChecking(false)
    }
  }

  return (
    <section aria-labelledby="delivery-check" className="rounded-card border border-line p-4">
      <h2 id="delivery-check" className="flex items-center gap-2 font-sans text-sm font-semibold">
        <Icon name="truck" className="size-4" />
        Check delivery
      </h2>
      <form onSubmit={check} noValidate className="mt-3 flex gap-2">
        <label htmlFor="delivery-pin" className="sr-only">
          PIN code
        </label>
        <input
          id="delivery-pin"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="PIN code"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
          aria-invalid={Boolean(error)}
          aria-describedby="delivery-result"
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-sm focus:border-ink focus:outline-none"
        />
        <button type="submit" disabled={checking} className="h-10 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-ink-soft disabled:opacity-60">
          {checking ? 'Checking…' : 'Check'}
        </button>
      </form>
      <div id="delivery-result" aria-live="polite" className="mt-2 text-sm">
        {error ? <p className="text-sale">{error}</p> : null}
        {estimate ? (
          <p className="text-ink-soft">
            Dispatch by <strong className="font-medium text-ink">{shortDay(estimate.dispatchOn)}</strong> · delivered{' '}
            <strong className="font-medium text-ink">
              {estimate.deliverFrom === estimate.deliverBy ? shortDay(estimate.deliverBy) : `${shortDay(estimate.deliverFrom)} – ${shortDay(estimate.deliverBy)}`}
            </strong>{' '}
            ({estimate.deliveryDays.min} to {estimate.deliveryDays.max} days to {estimate.pin})
          </p>
        ) : null}
      </div>
    </section>
  )
}
