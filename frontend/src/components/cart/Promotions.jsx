import Icon from '../common/Icon'
import { formatPrice, offerTitle } from '../../utils/format'
import { thumbnail } from '../../utils/images'

/** Summary rows for the offers that apply, under the subtotal. */
export function PromotionRows({ summary }) {
  const applied = summary.promotions ?? []
  if (!applied.length) return null

  return applied.map((promotion) => (
    <div key={promotion.promotionId} className="flex justify-between gap-3 text-forest">
      <dt className="min-w-0">
        <span className="flex items-start gap-1.5">
          <Icon name="tag" className="mt-0.5 size-4 shrink-0" />
          <span>{offerTitle(promotion)}</span>
        </span>
      </dt>
      <dd className="shrink-0">
        {promotion.discount > 0 ? `−${formatPrice(promotion.discount)}` : promotion.type === 'free_shipping' ? 'Free delivery' : 'Free gift'}
      </dd>
    </div>
  ))
}

/** "Add 1 more strap to get…" nudges for offers the cart almost reaches. */
export function PromotionHints({ hints }) {
  if (!hints?.length) return null

  return (
    <ul className="mt-4 space-y-2" aria-label="Offers you are close to">
      {hints.map((hint) => (
        <li key={hint.promotionId} className="flex gap-2 rounded-lg bg-cognac-soft/60 px-3 py-2.5 text-sm text-cognac-dark">
          <Icon name="sparkle" className="mt-0.5 size-4 shrink-0" />
          <span>{hint.message}</span>
        </li>
      ))}
    </ul>
  )
}

/** The free gift that ships with the order. */
export function GiftLine({ gift, compact = false }) {
  if (!gift) return null
  const image = compact ? 'size-14' : 'size-20 sm:size-24'

  return (
    <div className="flex gap-3 text-sm">
      <div className={`${image} shrink-0 overflow-hidden rounded-md bg-sand`}>
        {gift.image ? <img src={thumbnail(gift.image)} alt="" className="size-full object-cover" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <span className="inline-block rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
          Free gift
        </span>
        <p className="mt-1 truncate font-medium">{gift.product?.name}</p>
        <p className="text-xs text-muted">
          {[gift.color?.name, gift.size].filter(Boolean).join(' · ')}
          {gift.promotionTitle ? ` · ${gift.promotionTitle}` : ''}
        </p>
      </div>
      <p className="shrink-0 font-medium text-forest">Free</p>
    </div>
  )
}
