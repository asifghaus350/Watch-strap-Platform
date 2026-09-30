import { useEffect, useRef, useState } from 'react'

import FormField from '../../components/common/FormField'
import Icon from '../../components/common/Icon'

export { FormField as TextField }

const describedBy = (id, error, hint) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

function Message({ id, error, hint }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="mt-1.5 text-sm text-sale">
        {error}
      </p>
    )
  }
  return hint ? (
    <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
      {hint}
    </p>
  ) : null
}

const controlClass = (error) =>
  `mt-1.5 w-full rounded-lg border bg-surface text-sm focus:outline-none ${
    error ? 'border-sale focus:border-sale' : 'border-line focus:border-ink'
  }`

/** options: [{ value, label }] */
export function SelectField({ id, label, options, placeholder, error, hint, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlClass(error)} h-12 px-3`}
        {...props}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Message id={id} error={error} hint={hint} />
    </div>
  )
}

export function TextAreaField({ id, label, error, hint, rows = 4, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlClass(error)} px-4 py-3`}
        {...props}
      />
      <Message id={id} error={error} hint={hint} />
    </div>
  )
}

/** An on/off switch, e.g. "Active" or "Featured". */
export function ToggleField({ id, label, description, checked, onChange, disabled }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="block text-sm font-medium">
          {label}
        </label>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
          checked ? 'bg-forest' : 'bg-line'
        }`}
      >
        <span
          className={`inline-block size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`}
        />
      </button>
    </div>
  )
}

/**
 * A search box that reports its value after the user pauses typing, so a
 * list is not refetched on every keystroke.
 */
export function SearchInput({ value, onChange, placeholder = 'Search…', label = 'Search', delay = 350 }) {
  const [text, setText] = useState(value)
  const latest = useRef(onChange)

  useEffect(() => {
    latest.current = onChange
  }, [onChange])

  useEffect(() => {
    if (text.trim() === value) return undefined
    const timer = setTimeout(() => latest.current(text.trim()), delay)
    return () => clearTimeout(timer)
  }, [text, value, delay])

  return (
    <div className="relative w-full sm:w-72">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-full border border-line bg-surface pl-9 pr-4 text-sm focus:border-ink focus:outline-none"
      />
    </div>
  )
}

/** A compact select used above tables to filter the list. */
export function FilterSelect({ label, value, onChange, options, allLabel = 'All' }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
