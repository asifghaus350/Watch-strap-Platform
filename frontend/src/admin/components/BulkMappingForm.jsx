import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { adminCatalogApi, adminCompatibilityApi, adminWatchApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, Spinner } from '../../components/common/ui'
import { pluralize } from '../../utils/format'
import { targetsFrom } from '../mappingTargets'
import { SearchInput, SelectField } from './fields'

const MAX_MAPPINGS = 200

const active = (records) => (records || []).filter((record) => record.isActive)

/* ---------- Step 1: straps ---------- */

function ProductVariants({ productId, chosen, onToggle }) {
  const product = useQuery({
    queryKey: ['admin', 'product', productId],
    queryFn: () => adminCatalogApi.product(productId).then((envelope) => envelope.data),
  })

  if (product.isLoading) return <Spinner className="size-4" />
  if (product.isError) return <p className="text-sm text-sale">{product.error.message}</p>

  const variants = active(product.data.variants)
  if (variants.length === 0) return <p className="text-sm text-muted">This product has no active variants.</p>

  return (
    <div className="flex flex-wrap gap-2">
      {variants.map((variant) => {
        const label = [variant.sku, variant.optionLabel || variant.lugWidthId?.label, variant.colorId?.name].filter(Boolean).join(' · ')
        const checked = chosen.has(variant._id)
        return (
          <label
            key={variant._id}
            className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
              checked ? 'border-ink bg-paper' : 'border-line hover:border-ink/40'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggle(variant, product.data)}
              className="size-4 accent-ink"
            />
            {label}
            {variant.fitting === 'proprietary' ? <span className="text-xs text-cognac">connector</span> : null}
          </label>
        )
      })}
    </div>
  )
}

function StrapPicker({ chosen, onToggle }) {
  const [search, setSearch] = useState('')
  const [openProductId, setOpenProductId] = useState(null)

  const results = useQuery({
    queryKey: ['admin', 'products', { search, limit: 8, picker: true }],
    queryFn: () => adminCatalogApi.products({ search: search || undefined, limit: 8, sort: search ? undefined : 'newest' }),
  })

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={setSearch} label="Search straps" placeholder="Product name or SKU" />
      <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {results.isLoading ? (
          <li className="p-3">
            <Spinner className="size-4" />
          </li>
        ) : (results.data?.data || []).length === 0 ? (
          <li className="p-3 text-sm text-muted">No products match.</li>
        ) : (
          results.data.data.map((product) => (
            <li key={product._id} className="p-3">
              <button
                type="button"
                onClick={() => setOpenProductId(openProductId === product._id ? null : product._id)}
                aria-expanded={openProductId === product._id}
                className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
              >
                {product.name}
                <Icon name="chevronDown" className={`size-4 transition ${openProductId === product._id ? 'rotate-180' : ''}`} />
              </button>
              {openProductId === product._id ? (
                <div className="mt-3">
                  <ProductVariants productId={product._id} chosen={chosen} onToggle={onToggle} />
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

/* ---------- Step 2: watches ---------- */

function SizeList({ modelId, selected, onToggle, path }) {
  const sizes = useQuery({
    queryKey: ['admin', 'watches', 'size', modelId],
    queryFn: () => adminWatchApi.sizes(modelId).then((envelope) => envelope.data),
  })
  if (sizes.isLoading) return <Spinner className="size-4" />
  return (
    <ul className="ml-6 mt-1 flex flex-wrap gap-x-4 gap-y-1">
      {active(sizes.data).map((size) => (
        <li key={size._id}>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.has(`size:${path}:${size._id}`)}
              onChange={() => onToggle(`size:${path}:${size._id}`)}
              className="size-4 accent-ink"
            />
            {size.label}
          </label>
        </li>
      ))}
    </ul>
  )
}

function ModelList({ seriesId, selected, onToggle, covered }) {
  const [open, setOpen] = useState(() => new Set())
  const models = useQuery({
    queryKey: ['admin', 'watches', 'model', seriesId],
    queryFn: () => adminWatchApi.models(seriesId).then((envelope) => envelope.data),
  })
  if (models.isLoading) return <Spinner className="size-4" />
  return (
    <ul className="ml-6 mt-1 space-y-1">
      {active(models.data).map((model) => {
        const key = `model:${seriesId}:${model._id}`
        const whole = covered || selected.has(key)
        return (
          <li key={model._id}>
            <div className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                id={key}
                checked={whole}
                disabled={covered}
                onChange={() => onToggle(key)}
                className="size-4 accent-ink"
              />
              <label htmlFor={key}>{model.name}</label>
              {!whole ? (
                <button
                  type="button"
                  onClick={() => setOpen((current) => new Set(current.has(model._id) ? [...current].filter((id) => id !== model._id) : [...current, model._id]))}
                  className="text-xs text-muted underline underline-offset-2"
                >
                  {open.has(model._id) ? 'Hide sizes' : 'Pick sizes'}
                </button>
              ) : null}
            </div>
            {open.has(model._id) && !whole ? (
              <SizeList modelId={model._id} selected={selected} onToggle={onToggle} path={`${seriesId}:${model._id}`} />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function WatchPicker({ brandId, selected, onToggle }) {
  const [open, setOpen] = useState(() => new Set())
  const series = useQuery({
    queryKey: ['admin', 'watches', 'series', brandId],
    queryFn: () => adminWatchApi.series(brandId).then((envelope) => envelope.data),
    enabled: Boolean(brandId),
  })

  if (!brandId) return <p className="text-sm text-muted">Choose a brand first.</p>
  if (series.isLoading) return <Spinner className="size-4" />

  const wholeBrand = selected.has('brand')

  return (
    <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-line p-3">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={wholeBrand} onChange={() => onToggle('brand')} className="size-4 accent-ink" />
        Every watch of this brand
      </label>
      <ul className="space-y-1.5">
        {active(series.data).map((item) => {
          const key = `series:${item._id}`
          const whole = wholeBrand || selected.has(key)
          return (
            <li key={item._id}>
              <div className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  id={key}
                  checked={whole}
                  disabled={wholeBrand}
                  onChange={() => onToggle(key)}
                  className="size-4 accent-ink"
                />
                <label htmlFor={key} className="font-medium">
                  {item.name}
                </label>
                <button
                  type="button"
                  onClick={() => setOpen((current) => new Set(current.has(item._id) ? [...current].filter((id) => id !== item._id) : [...current, item._id]))}
                  className="text-xs text-muted underline underline-offset-2"
                >
                  {open.has(item._id) ? 'Hide models' : 'Pick models'}
                </button>
              </div>
              {open.has(item._id) ? (
                <ModelList seriesId={item._id} selected={selected} onToggle={onToggle} covered={whole} />
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Links several straps to several watches in one request. */
export default function BulkMappingForm({ brands, defaultBrandId, onSaved, onCancel }) {
  const [straps, setStraps] = useState(() => new Map()) // variantId → label
  const [brandId, setBrandId] = useState(defaultBrandId || '')
  const [selected, setSelected] = useState(() => new Set())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const toggleStrap = (variant, product) => {
    const next = new Map(straps)
    if (next.has(variant._id)) next.delete(variant._id)
    else next.set(variant._id, `${product.name} · ${variant.sku}`)
    setStraps(next)
  }

  const toggleWatch = (key) => {
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setSelected(next)
  }

  const targets = targetsFrom(selected)
  const total = straps.size * targets.length

  const submit = async () => {
    setError('')
    const mappings = [...straps.keys()].flatMap((variantId) =>
      targets.map((target) => ({ variantId, watchBrandId: brandId, ...target }))
    )
    setSaving(true)
    try {
      const { data } = await adminCompatibilityApi.createBulk(mappings)
      onSaved(data)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-sans text-sm font-semibold">1. Straps</h3>
        <p className="mt-0.5 text-xs text-muted">Open a product and tick the variants that fit.</p>
        <div className="mt-3">
          <StrapPicker chosen={straps} onToggle={toggleStrap} />
        </div>
        {straps.size ? (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Chosen straps">
            {[...straps].map(([id, label]) => (
              <li key={id} className="flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-xs text-paper">
                {label}
                <button type="button" aria-label={`Remove ${label}`} onClick={() => setStraps(new Map([...straps].filter(([key]) => key !== id)))}>
                  <Icon name="close" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section>
        <h3 className="font-sans text-sm font-semibold">2. Watches they fit</h3>
        <div className="mt-3 space-y-3">
          <SelectField
            id="mappingBrand"
            label="Brand"
            placeholder="Choose…"
            options={brands.map((brand) => ({ value: brand._id, label: brand.name }))}
            value={brandId}
            onChange={(event) => {
              setBrandId(event.target.value)
              setSelected(new Set())
            }}
          />
          <WatchPicker key={brandId} brandId={brandId} selected={selected} onToggle={toggleWatch} />
        </div>
      </section>

      <div className="rounded-lg bg-paper px-4 py-3 text-sm">
        {pluralize(straps.size, 'strap')} × {pluralize(targets.length, 'watch group')} ={' '}
        <strong>{pluralize(total, 'mapping')}</strong>
        {total > MAX_MAPPINGS ? <span className="block text-sale">Add up to {MAX_MAPPINGS} at a time.</span> : null}
        <span className="block text-xs text-muted">Mappings that already exist are skipped.</span>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" onClick={submit} loading={saving} disabled={!brandId || total === 0 || total > MAX_MAPPINGS}>
          Add {pluralize(total, 'mapping')}
        </Button>
      </div>
    </div>
  )
}
