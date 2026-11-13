import Icon from '../common/Icon'
import { useSettings } from '../../hooks/useSettings'
import { trustBadges } from '../../utils/trustBadges'

/** The tiles of `trustBadges` (utils/trustBadges.js) for this strap or watch. */
export default function TrustBadges({ className = 'mt-6', ...product }) {
  const settings = useSettings()
  const badges = trustBadges(settings, product)

  return (
    <ul aria-label="Our promises" className={`grid grid-cols-3 gap-2 sm:grid-cols-5 ${className}`}>
      {badges.map((badge) => (
        <li key={badge.icon + badge.title} className="flex flex-col items-center rounded-lg border border-line bg-surface px-1.5 py-3 text-center">
          <Icon name={badge.icon} className="size-6 text-forest" />
          <span className="mt-2 text-xs font-semibold leading-tight text-ink">{badge.title}</span>
          <span className="text-[11px] leading-tight text-ink-soft">{badge.text}</span>
        </li>
      ))}
    </ul>
  )
}
