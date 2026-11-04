import { DEFAULT_SETTINGS } from '../config/site'
import { formatPrice } from './format'

/**
 * Online payment as the server has it: "razorpay", "demo", or null when it is
 * off (production without Razorpay keys). Until the settings arrive, it counts
 * as on, so nothing is blocked by a slow request.
 */
export const onlinePaymentOf = (settings) => (settings?.features ? settings.features.onlinePayment : 'demo')

/**
 * Why an amount cannot be paid at all, or null: online payment is off and
 * cash on delivery is off or below the amount (M10 Part 4: a watch above the
 * COD limit says so on its page instead of failing at checkout).
 */
export const cannotPayReason = (settings, amount) => {
  if (onlinePaymentOf(settings)) return null
  const codLimit = settings?.codLimit ?? DEFAULT_SETTINGS.codLimit
  if (codLimit && amount <= codLimit) return null
  return codLimit
    ? `Cash on delivery is available on orders up to ${formatPrice(codLimit)}, and online payment is coming soon.`
    : 'Online payment is coming soon.'
}
