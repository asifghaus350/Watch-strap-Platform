import { useEffect } from 'react'

import { SORT_OPTIONS } from '../../utils/filters'
import Icon from '../common/Icon'

export function SortSelect({ value, onChange, options = SORT_OPTIONS }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Sort</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-full border border-line bg-surface pl-3 pr-8 text-sm focus:border-ink focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Removable chips for the filters currently applied. */
export function ActiveFilters({ chips, onRemove, onClear }) {
  if (!chips.length) return null

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onRemove(chip.key)}
          className="inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-sm hover:bg-line"
        >
          {chip.label}
          <Icon name="close" className="size-3.5" />
          <span className="sr-only">Remove filter</span>
        </button>
      ))}
      <button type="button" onClick={onClear} className="px-2 text-sm text-muted underline underline-offset-2 hover:text-ink">
        Clear all
      </button>
    </div>
  )
}

/** Full-height filter drawer for small screens. */
export function FilterDrawer({ open, onClose, resultCount, children }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close filters" onClick={onClose} />
      <div className="absolute inset-y-0 right-0 flex w-[90%] max-w-sm flex-col bg-surface">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <span className="font-display text-lg">Filters</span>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-sand" aria-label="Close filters">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5">{children}</div>
        <div className="border-t border-line p-4">
          <button
            type="button"
            onClick={onClose}
            className="h-12 w-full rounded-full bg-ink text-sm font-medium text-paper"
          >
            Show {resultCount ?? ''} results
          </button>
        </div>
      </div>
    </div>
  )
}
