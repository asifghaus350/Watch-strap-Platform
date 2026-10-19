import { useState } from 'react'

import { Group } from '../catalog/FilterPanel'

/** Options shown before "Show all" in a long filter. */
const SHORT_LIST = 6
// Open at first; the rest start closed so the list stays short.
const OPEN_AT_FIRST = new Set(['condition', 'brand', 'price', 'gender', 'grade', 'decade'])

function FacetOptions({ facet, onToggle }) {
  const [all, setAll] = useState(false)
  const selected = facet.options.filter((option) => option.selected)
  const shown = all ? facet.options : [...new Set([...facet.options.slice(0, SHORT_LIST), ...selected])]
  const hidden = facet.options.length - shown.length

  return (
    <>
      <ul className="space-y-1">
        {shown.map((option) => (
          <li key={option.value}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md py-1.5 text-sm text-ink-soft hover:text-ink">
              <input
                type={facet.single ? 'radio' : 'checkbox'}
                name={`reborn-${facet.key}`}
                checked={option.selected}
                onChange={() => onToggle(facet, option.value)}
                onClick={() => facet.single && option.selected && onToggle(facet, option.value)}
                className="size-4 shrink-0 accent-cognac"
              />
              {option.hex ? (
                <span
                  className="size-4 shrink-0 rounded-full border border-ink/10 dark:border-ink/40"
                  style={{ backgroundColor: option.hex }}
                  aria-hidden="true"
                />
              ) : null}
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              <span className="text-xs tabular-nums text-muted">
                {option.count}
                <span className="sr-only">{option.count === 1 ? ' watch' : ' watches'}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {hidden > 0 || all ? (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 text-sm font-medium underline underline-offset-2">
          {all ? 'Show fewer' : `Show all ${facet.options.length}`}
        </button>
      ) : null}
    </>
  )
}

/**
 * Watch Reborn filters from the listing's `meta.facets`. A filter is shown
 * when it can narrow the list: two options or more, or one that is ticked
 * or covers only some of the watches. `hidden` drops filters fixed by the
 * page (the type on /reborn/new, the brand on a brand page).
 */
export default function WatchFilters({ facets = [], total = 0, hidden = [], inStock, onToggle, onInStock }) {
  const useful = facets.filter(
    (facet) =>
      !hidden.includes(facet.key) &&
      (facet.options.length > 1 || facet.options.some((option) => option.selected || option.count < total))
  )

  return (
    <div>
      <Group title="Availability">
        <label className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm text-ink-soft hover:text-ink">
          <input type="checkbox" checked={inStock} onChange={(event) => onInStock(event.target.checked)} className="size-4 rounded accent-cognac" />
          Available now only
        </label>
      </Group>
      {useful.map((facet) => (
        <Group key={facet.key} title={facet.label} defaultOpen={OPEN_AT_FIRST.has(facet.key) || facet.options.some((option) => option.selected)}>
          <FacetOptions facet={facet} onToggle={onToggle} />
        </Group>
      ))}
    </div>
  )
}
