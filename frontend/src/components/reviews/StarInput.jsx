import { useId, useState } from 'react'

const WORDS = { 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good', 5: 'Excellent' }

/**
 * Pick 1–5 stars. Real radio buttons underneath, so it works with the
 * keyboard (arrow keys) and screen readers.
 */
export default function StarInput({ value, onChange, error, label = 'Your rating' }) {
  const name = useId()
  const [hover, setHover] = useState(0)
  const shown = hover || value

  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1.5 flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((stars) => (
            <label key={stars} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(stars)}>
              <input
                type="radio"
                name={name}
                value={stars}
                checked={value === stars}
                onChange={() => onChange(stars)}
                className="peer sr-only"
                aria-label={`${stars} star${stars === 1 ? '' : 's'}: ${WORDS[stars]}`}
              />
              <span
                aria-hidden="true"
                className={`block text-3xl leading-none transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cognac ${
                  stars <= shown ? 'text-cognac' : 'text-line'
                }`}
              >
                ★
              </span>
            </label>
          ))}
        </div>
        <span className="text-sm text-muted">{shown ? WORDS[shown] : 'Tap a star'}</span>
      </div>
      {error ? (
        <p id={`${name}-error`} className="mt-1.5 text-sm text-sale">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
