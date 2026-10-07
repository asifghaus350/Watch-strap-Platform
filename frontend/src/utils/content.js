import { formatPrice } from './format'

/** Fills {freeShipping} and {shippingFee} in page text from the store settings. */
export const fillPlaceholders = (text, values = {}) =>
  text
    .replaceAll('{freeShipping}', values.freeShippingThreshold !== undefined ? formatPrice(values.freeShippingThreshold) : 'the free-delivery amount')
    .replaceAll('{shippingFee}', values.shippingFee !== undefined ? formatPrice(values.shippingFee) : 'a small fee')
