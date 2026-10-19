import { Link, useLocation } from 'react-router-dom'

import { MAX_COMPARE, useCompare, useWatchCompare } from '../../hooks/useCompare'
import { useSection } from '../../hooks/useSection'
import Icon from '../common/Icon'

/**
 * A small bar at the bottom of the shop while straps are picked for
 * comparison; inside Watch Reborn (M11), the watches picked instead.
 */
export default function CompareBar() {
  const straps = useCompare()
  const watches = useWatchCompare()
  const { pathname } = useLocation()
  const inReborn = useSection() === 'watches'
  const { items, clear } = inReborn ? watches : straps
  const [noun, comparePath] = inReborn ? ['watches', '/reborn/compare'] : ['straps', '/compare']
  if (!items.length || pathname === comparePath || pathname.startsWith('/checkout')) return null

  return (
    <>
    {/* Room under the footer (in its colour), so the last buttons scroll clear of the bar. */}
    <div className="theme-fixed h-20 bg-ink" aria-hidden="true" />
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div
        role="region"
        aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} to compare`}
        className="theme-fixed pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink py-2 pl-5 pr-2 text-sm text-paper shadow-xl"
      >
        <span className="truncate">
          {items.length} of {MAX_COMPARE} {noun} picked
        </span>
        <Link to={comparePath} className="shrink-0 rounded-full bg-paper px-4 py-2 font-medium text-ink hover:bg-sand">
          Compare
        </Link>
        <button
          type="button"
          onClick={clear}
          aria-label="Clear the comparison"
          className="shrink-0 rounded-full p-2 hover:bg-white/10"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>
    </div>
    </>
  )
}
