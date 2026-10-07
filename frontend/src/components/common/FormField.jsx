import { useState } from 'react'

import Icon from './Icon'

/**
 * Labelled input with an error message tied to it for screen readers.
 * Password inputs get a button that shows or hides what was typed.
 */
export default function FormField({ id, label, error, hint, type, ...inputProps }) {
  const [visible, setVisible] = useState(false)
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  const isPassword = type === 'password'

  const input = (
    <input
      id={id}
      type={isPassword && visible ? 'text' : type}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy}
      className={`mt-1.5 h-12 w-full rounded-lg border bg-surface px-4 text-sm focus:outline-none ${isPassword ? 'pr-12' : ''} ${
        error ? 'border-sale focus:border-sale' : 'border-line focus:border-ink'
      }`}
      {...inputProps}
    />
  )

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            onClick={() => setVisible((shown) => !shown)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            aria-controls={id}
            className="absolute right-1.5 top-[calc(50%+3px)] flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-ink"
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} className="size-5" />
          </button>
        </div>
      ) : (
        input
      )}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-sale">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
