import Icon from '../common/Icon'
import { deliveryWindow } from '../../utils/format'

/**
 * When the order should arrive (the API's expectedDelivery, from the
 * delivery PIN). Nothing once it is delivered, cancelled or returned.
 */
export default function ExpectedDelivery({ estimate }) {
  if (!estimate?.from || !estimate?.by) return null
  return (
    <p className="mb-5 flex items-start gap-2 rounded-lg bg-forest-soft px-3 py-2.5 text-sm text-forest">
      <Icon name="truck" className="mt-0.5 size-4 shrink-0" />
      <span>
        Expected delivery: <span className="font-semibold">{deliveryWindow(estimate)}</span>
      </span>
    </p>
  )
}
