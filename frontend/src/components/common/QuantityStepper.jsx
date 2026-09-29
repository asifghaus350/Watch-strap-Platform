import Icon from './Icon'

/** − 2 + control. Buttons disable at the limits instead of erroring. */
export default function QuantityStepper({ value, min = 1, max = 10, onChange, disabled, label = 'Quantity', size = 'md' }) {
  const box = size === 'sm' ? 'h-9' : 'h-11'
  const button = `flex ${size === 'sm' ? 'w-9' : 'w-11'} items-center justify-center text-ink-soft hover:text-ink disabled:opacity-30`

  return (
    <div className={`inline-flex ${box} items-center rounded-full border border-line bg-surface`} role="group" aria-label={label}>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= min}
        aria-label="Decrease quantity"
      >
        <Icon name="minus" className="size-4" />
      </button>
      <span className="min-w-8 text-center text-sm font-medium tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="Increase quantity"
      >
        <Icon name="plus" className="size-4" />
      </button>
    </div>
  )
}
