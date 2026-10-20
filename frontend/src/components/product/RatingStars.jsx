import { pluralize } from '../../utils/format'

/** Five stars filled to the rating, plus the review count. */
export default function RatingStars({ value = 0, count, className = '', size = 'sm' }) {
  const percent = Math.max(0, Math.min(100, (value / 5) * 100))

  return (
    <div className={`flex items-center gap-1.5 text-muted ${size === 'md' ? 'text-base' : 'text-xs'} ${className}`}>
      <span className="relative inline-block leading-none" aria-hidden="true">
        <span className="text-line">★★★★★</span>
        <span className="absolute inset-0 overflow-hidden text-cognac" style={{ width: `${percent}%` }}>
          ★★★★★
        </span>
      </span>
      <span className="sr-only">Rated {value.toFixed(1)} out of 5</span>
      {count !== undefined ? <span>({pluralize(count, 'review')})</span> : null}
    </div>
  )
}
