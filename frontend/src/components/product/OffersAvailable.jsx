import { useState } from 'react'

import Icon from '../common/Icon'
import { couponOfferText, couponsForKind, useCouponOffers } from '../../hooks/useCouponOffers'
import { promotionsFor, useLivePromotions } from '../../hooks/usePromotions'

/** Copies a code; says "Copied" for a moment (and still shows the code if the browser refuses). */
function CopyCode({ code }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy code ${code}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-dashed border-cognac/60 bg-surface px-2 py-1 font-mono text-xs font-semibold tracking-wide text-ink hover:border-cognac"
    >
      {code}
      <span className="font-sans text-[11px] font-medium text-cognac">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

/**
 * "Offers available" on a strap or watch page: the running offers that
 * count this product (applied by themselves in the cart) and the coupons
 * the store shows on the site, each with its code to copy. Nothing when
 * there are none.
 */
export default function OffersAvailable({ product, className = 'mt-5' }) {
  const { data: live = [] } = useLivePromotions()
  const { data: coupons = [] } = useCouponOffers()
  const offers = promotionsFor(product, live)
  const codes = couponsForKind(coupons, product.kind)
  if (!offers.length && !codes.length) return null

  return (
    <section aria-labelledby="offers-heading" className={`rounded-card border border-line bg-surface p-4 ${className}`}>
      <h2 id="offers-heading" className="flex items-center gap-2 font-sans text-sm font-semibold">
        <Icon name="tag" className="size-4 text-cognac" />
        Offers available
      </h2>
      <ul className="mt-3 space-y-3 text-sm">
        {offers.map((offer) => (
          <li key={offer._id} className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-forest" />
            <span className="min-w-0">
              <span className="font-medium text-forest">{offer.title}</span>
              <span className="block text-xs text-ink-soft">{offer.description || 'Applied by itself in your cart.'}</span>
            </span>
          </li>
        ))}
        {codes.map((coupon) => (
          <li key={coupon._id} className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-cognac" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{couponOfferText(coupon)}</span>
              {coupon.description ? <span className="block text-xs text-ink-soft">{coupon.description}</span> : null}
              <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                <CopyCode code={coupon.code} />
                Use it at checkout
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
