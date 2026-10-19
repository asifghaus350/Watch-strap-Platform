import { useState } from 'react'

import { useColors, useLugWidths, useMaterials, useStrapTypes } from '../../hooks/queries'
import Icon from '../common/Icon'

/** A collapsible filter group (also used by the Watch Reborn filters). */
export function Group({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <fieldset className="border-b border-line py-5">
      <legend className="w-full">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex w-full items-center justify-between text-sm font-semibold"
        >
          {title}
          <Icon name="chevronDown" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </legend>
      {open ? <div className="mt-3">{children}</div> : null}
    </fieldset>
  )
}

/** Single-choice list: clicking the active option clears it. */
function OptionList({ name, options, value, onChange }) {
  return (
    <ul className="space-y-1">
      {options.map((option) => {
        const checked = value === option.value
        return (
          <li key={option.value}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md py-1.5 text-sm text-ink-soft hover:text-ink">
              <input
                type="radio"
                name={name}
                checked={checked}
                onChange={() => onChange(option.value)}
                onClick={() => checked && onChange(null)}
                className="size-4 accent-cognac"
              />
              {option.swatch ? (
                <span
                  className="size-4 rounded-full border border-ink/10 dark:border-ink/40"
                  style={{ backgroundColor: option.swatch }}
                  aria-hidden="true"
                />
              ) : null}
              {option.label}
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm text-ink-soft hover:text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked ? 'true' : null)}
        className="size-4 rounded accent-cognac"
      />
      {label}
    </label>
  )
}

function PriceRange({ minPrice, maxPrice, onApply }) {
  const [min, setMin] = useState(minPrice || '')
  const [max, setMax] = useState(maxPrice || '')

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onApply({ minPrice: min || null, maxPrice: max || null })
      }}
      className="flex items-end gap-2"
    >
      {[
        ['Min ₹', min, setMin, 'price-min'],
        ['Max ₹', max, setMax, 'price-max'],
      ].map(([label, value, setValue, id]) => (
        <div key={id} className="flex-1">
          <label htmlFor={id} className="text-xs text-muted">
            {label}
          </label>
          <input
            id={id}
            type="number"
            min="0"
            inputMode="numeric"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
        </div>
      ))}
      <button type="submit" className="h-10 rounded-lg bg-ink px-3 text-sm text-paper hover:bg-ink-soft">
        Go
      </button>
    </form>
  )
}

/**
 * Listing filters. `filters` is the current URL state; `onChange` receives
 * a partial update ({ material: 'suede' } or { material: null } to clear).
 */
export default function FilterPanel({ filters, onChange }) {
  const { data: strapTypes = [] } = useStrapTypes()
  const { data: materials = [] } = useMaterials()
  const { data: colors = [] } = useColors()
  const { data: lugWidths = [] } = useLugWidths()

  const set = (key) => (value) => onChange({ [key]: value })

  return (
    <div>
      <Group title="Availability">
        <Toggle label="In stock only" checked={filters.inStock === 'true'} onChange={set('inStock')} />
        <Toggle label="On sale" checked={filters.onSale === 'true'} onChange={set('onSale')} />
        <Toggle label="New arrivals" checked={filters.newArrival === 'true'} onChange={set('newArrival')} />
      </Group>

      <Group title="Strap type">
        <OptionList
          name="category"
          value={filters.category}
          onChange={set('category')}
          options={strapTypes.map((type) => ({ value: type.slug, label: type.name }))}
        />
      </Group>

      <Group title="Lug width">
        <div className="flex flex-wrap gap-2">
          {lugWidths.map((width) => {
            const active = filters.lugWidth === width.label
            return (
              <button
                key={width._id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ lugWidth: active ? null : width.label })}
                className={`rounded-full border px-3 py-1.5 text-sm transition ${
                  active ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
                }`}
              >
                {width.label}
              </button>
            )
          })}
        </div>
      </Group>

      <Group title="Material">
        <OptionList
          name="material"
          value={filters.material}
          onChange={set('material')}
          options={materials.map((material) => ({ value: material.slug, label: material.name }))}
        />
      </Group>

      <Group title="Colour">
        <OptionList
          name="color"
          value={filters.color}
          onChange={set('color')}
          options={colors.map((color) => ({ value: color.slug, label: color.name, swatch: color.hexCode }))}
        />
      </Group>

      <Group title="Price">
        <PriceRange
          key={`${filters.minPrice}-${filters.maxPrice}`}
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onApply={onChange}
        />
      </Group>
    </div>
  )
}
