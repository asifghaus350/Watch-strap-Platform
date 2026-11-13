import { useRef } from 'react'

import Icon from '../common/Icon'

/**
 * A row of cards that scrolls sideways (M11 Part 3), with arrows on wider
 * screens. The row scrolls inside itself, so the page never gets wider.
 * From `sm` the cards fill the row exactly (3, then 4 from `lg`) with no
 * card cut at the edge, and the arrows move one full row; phones show two
 * cards and the edge of the next, the hint to swipe.
 */
export default function Carousel({ title, eyebrow, label = title, action, children }) {
  const row = useRef(null)
  const scroll = (direction) => row.current?.scrollBy({ left: direction * row.current.clientWidth, behavior: 'smooth' })

  return (
    <section aria-label={label} className="min-w-0">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          {eyebrow ? <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-cognac">{eyebrow}</p> : null}
          <h2 className="text-2xl sm:text-3xl">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <button type="button" onClick={() => scroll(-1)} aria-label={`Scroll ${label} back`} className="hidden size-9 items-center justify-center rounded-full border border-line hover:border-ink sm:flex">
            <Icon name="chevronLeft" className="size-4" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label={`Scroll ${label} on`} className="hidden size-9 items-center justify-center rounded-full border border-line hover:border-ink sm:flex">
            <Icon name="chevronRight" className="size-4" />
          </button>
        </div>
      </div>
      <ul ref={row} className="-mx-1 flex snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto px-1 pb-3 sm:gap-6 sm:[scrollbar-width:none]">
        {children.map((child) => (
          <li key={child.key} className="w-[44%] shrink-0 snap-start sm:w-[calc((100%-3rem)/3)] lg:w-[calc((100%-4.5rem)/4)]">
            {child}
          </li>
        ))}
      </ul>
    </section>
  )
}
