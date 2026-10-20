import { formatPrice } from './format'

const count = (value, one, many, fallback) => (value === undefined ? fallback : `${value} ${value === 1 ? one : many}`)

/**
 * Fills page text placeholders from the store settings, so policies follow
 * what the admin sets: {freeShipping}, {shippingFee}, {codLimit},
 * {returnDaysStrap}, {returnDaysWatch} and {returnHoursVintage}.
 */
export const fillPlaceholders = (text, values = {}) =>
  text
    .replaceAll('{freeShipping}', values.freeShippingThreshold !== undefined ? formatPrice(values.freeShippingThreshold) : 'the free-delivery amount')
    .replaceAll('{shippingFee}', values.shippingFee !== undefined ? formatPrice(values.shippingFee) : 'a small fee')
    .replaceAll('{codLimit}', values.codLimit ? formatPrice(values.codLimit) : 'the cash on delivery limit')
    .replaceAll('{returnDaysStrap}', count(values.returnDaysStrap, 'day', 'days', 'a few days'))
    .replaceAll('{returnDaysWatch}', count(values.returnDaysWatch, 'day', 'days', 'a few days'))
    .replaceAll('{returnHoursVintage}', count(values.returnHoursVintage, 'hour', 'hours', 'a short time'))
