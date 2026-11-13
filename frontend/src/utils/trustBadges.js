import { DEFAULT_SETTINGS } from '../config/site'
import { formatPrice } from './format'
import { onlinePaymentOf } from './payment'

const setting = (settings, key) => settings?.[key] ?? DEFAULT_SETTINGS[key]

/**
 * The promises for this strap or watch, as small icon tiles under the buy
 * buttons. Every line comes from its data or the store settings (warranty,
 * delivery threshold, return window, COD limit), so a tile never promises
 * what the store does not offer: no COD tile above the limit, no free
 * delivery claim below the threshold.
 *
 * @param {{ kind: 'strap' | 'watch', price: number, vintage?: boolean, warrantyMonths?: number, authorised?: boolean }} props
 */
export const trustBadges = (settings, { kind, price, vintage = false, warrantyMonths, authorised = false }) => {
  const freeFrom = setting(settings, 'freeShippingThreshold')
  const codLimit = setting(settings, 'codLimit')
  const online = onlinePaymentOf(settings)
  const isWatch = kind === 'watch'

  const warranty = isWatch
    ? warrantyMonths
      ? { icon: 'shield', title: `${warrantyMonths}-Month`, text: vintage ? 'Movement warranty' : 'Brand warranty' }
      : null
    : { icon: 'shield', title: '1-Year', text: 'Warranty' }

  const delivery = price >= freeFrom ? { icon: 'truck', title: 'Free', text: 'Delivery' } : { icon: 'truck', title: 'Free delivery', text: `Above ${formatPrice(freeFrom)}` }

  const returns = vintage
    ? { icon: 'undo', title: `${setting(settings, 'returnHoursVintage')}-Hour`, text: 'Return if not as described' }
    : { icon: 'undo', title: `${setting(settings, isWatch ? 'returnDaysWatch' : 'returnDaysStrap')}-Day`, text: 'Easy return' }

  const payment =
    codLimit && price <= codLimit
      ? { icon: 'cash', title: 'Cash on', text: 'Delivery' }
      : online
        ? { icon: 'card', title: 'Secure', text: 'Online payment' }
        : null

  const fifth = isWatch
    ? vintage
      ? { icon: 'eye', title: 'Checked', text: 'By our watchmaker' }
      : { icon: 'check', title: authorised ? 'Authorised' : 'Genuine', text: authorised ? 'Dealer' : 'Product' }
    : { icon: 'check', title: 'Checked fit', text: 'With Find My Strap' }

  return [warranty, delivery, returns, payment, fifth].filter(Boolean)
}
