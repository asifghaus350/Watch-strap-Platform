import { useQuery } from '@tanstack/react-query'

import { couponApi } from '../api/endpoints'
import { formatPrice } from '../utils/format'

/** Coupons the store shows on the site (public). */
export function useCouponOffers() {
  return useQuery({
    queryKey: ['coupons', 'offers'],
    queryFn: () => couponApi.offers().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
}

/** Coupons for a strap or a watch ("straps", "watches" or "both"). */
export const couponsForKind = (coupons = [], kind) =>
  coupons.filter((coupon) => coupon.appliesTo === 'both' || coupon.appliesTo === (kind === 'watch' ? 'watches' : 'straps'))

/** "Flat ₹500 off on orders above ₹10,000", "10% off, up to ₹1,000". */
export const couponOfferText = (coupon) => {
  const off =
    coupon.discountType === 'percentage'
      ? `${coupon.discountValue}% off${coupon.maximumDiscount ? `, up to ${formatPrice(coupon.maximumDiscount)}` : ''}`
      : `Flat ${formatPrice(coupon.discountValue)} off`
  const what = coupon.appliesTo === 'watches' ? ' on watches' : coupon.appliesTo === 'straps' ? ' on straps' : ''
  return `${off}${what}${coupon.minimumOrderValue ? ` above ${formatPrice(coupon.minimumOrderValue)}` : ''}`
}
