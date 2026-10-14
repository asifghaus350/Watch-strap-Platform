import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { adminCatalogApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { formatPrice } from '../../utils/format'
import { inputToPaise, paiseToInput } from '../format'
import { useCatalogList } from '../hooks/useCatalogLists'
import DataTable from './DataTable'
import { SelectField, TextField, ToggleField } from './fields'
import ImageUploader from './ImageUploader'
import { ConfirmDialog, Modal } from './Modal'
import { Panel, StatusPill } from './PageHeader'
import { thumbnail } from '../../utils/images'

const SKU = /^[A-Z0-9_-]+$/

const idOf = (value) => (value && typeof value === 'object' ? value._id : value ?? '')

const toForm = (variant) => ({
  sku: variant?.sku ?? '',
  fitting: variant?.fitting ?? 'standard',
  lugWidthId: idOf(variant?.lugWidthId),
  optionLabel: variant?.optionLabel ?? '',
  colorId: idOf(variant?.colorId),
  materialId: idOf(variant?.materialId),
  price: paiseToInput(variant?.price),
  compareAtPrice: paiseToInput(variant?.compareAtPrice),
  stock: variant ? String(variant.stock) : '0',
  lowStockThreshold: String(variant?.lowStockThreshold ?? 5),
  strapLength: variant?.strapLength ?? '',
  closureType: variant?.closureType ?? '',
  wristSizeMin: variant?.wristSizeMin ?? '',
  wristSizeMax: variant?.wristSizeMax ?? '',
  images: variant?.images ?? [],
  isActive: variant?.isActive ?? true,
})

const wholeNumber = (text) => /^\d+$/.test(String(text).trim())

const validate = (values) => {
  const errors = {}
  if (!SKU.test(values.sku)) errors.sku = 'Use capital letters, numbers, hyphens or underscores'
  if (values.fitting === 'standard' && !values.lugWidthId) errors.lugWidthId = 'Standard straps need a lug width'

  const price = inputToPaise(values.price)
  if (price === null || Number.isNaN(price)) errors.price = 'Enter the price in rupees, e.g. 2499'
  const compareAt = inputToPaise(values.compareAtPrice)
  if (Number.isNaN(compareAt)) errors.compareAtPrice = 'Enter an amount in rupees, or leave it empty'
  else if (compareAt !== null && !Number.isNaN(price) && price !== null && compareAt <= price) {
    errors.compareAtPrice = 'The original price must be higher than the selling price'
  }

  if (!wholeNumber(values.stock)) errors.stock = 'Use a whole number, 0 or more'
  if (!wholeNumber(values.lowStockThreshold)) errors.lowStockThreshold = 'Use a whole number, 0 or more'

  for (const name of ['wristSizeMin', 'wristSizeMax']) {
    const value = String(values[name]).trim()
    if (value && !(wholeNumber(value) && Number(value) >= 100 && Number(value) <= 300)) errors[name] = 'Between 100 and 300 mm'
  }
  if (!errors.wristSizeMax && values.wristSizeMin && values.wristSizeMax && Number(values.wristSizeMax) < Number(values.wristSizeMin)) {
    errors.wristSizeMax = 'Must be at least the minimum'
  }
  return errors
}

const orNull = (text) => (String(text).trim() === '' ? null : String(text).trim())

const toPayload = (values, productId, isNew) => ({
  ...(isNew ? { productId } : {}),
  sku: values.sku,
  fitting: values.fitting,
  lugWidthId: values.lugWidthId || null,
  optionLabel: values.fitting === 'proprietary' ? values.optionLabel.trim() : '',
  colorId: values.colorId || null,
  materialId: values.materialId || null,
  price: inputToPaise(values.price),
  compareAtPrice: inputToPaise(values.compareAtPrice),
  stock: Number(values.stock),
  lowStockThreshold: Number(values.lowStockThreshold),
  strapLength: orNull(values.strapLength),
  closureType: orNull(values.closureType),
  wristSizeMin: values.wristSizeMin === '' ? null : Number(values.wristSizeMin),
  wristSizeMax: values.wristSizeMax === '' ? null : Number(values.wristSizeMax),
  images: values.images,
  isActive: values.isActive,
})

const options = (records, current) =>
  (records || [])
    .filter((record) => record.isActive || record._id === current)
    .map((record) => ({ value: record._id, label: record.label ?? record.name }))

function VariantForm({ product, variant, onSaved, onCancel }) {
  const colors = useCatalogList('colors')
  const materials = useCatalogList('materials')
  const lugWidths = useCatalogList('lug-widths')
  const [values, setValues] = useState(() => toForm(variant))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues({ ...values, [name]: name === 'sku' ? value.toUpperCase() : value })
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })
  const select = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const payload = toPayload(values, product._id, !variant)
      const { data } = variant
        ? await adminCatalogApi.updateVariant(variant._id, payload)
        : await adminCatalogApi.createVariant(payload)
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <fieldset>
        <legend className="text-sm font-medium">Fitting</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[
            { value: 'standard', title: 'Standard spring bars', text: 'Fits any watch with the same lug width' },
            { value: 'proprietary', title: 'Brand connector', text: 'Apple Watch, Samsung…: fits only mapped watches' },
          ].map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer gap-2.5 rounded-lg border p-3 text-sm ${
                values.fitting === option.value ? 'border-ink ring-1 ring-ink' : 'border-line'
              }`}
            >
              <input
                type="radio"
                name="fitting"
                value={option.value}
                checked={values.fitting === option.value}
                onChange={() => set('fitting', option.value)}
                className="mt-0.5 accent-ink"
              />
              <span>
                <span className="block font-medium">{option.title}</span>
                <span className="text-xs text-muted">{option.text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="sku" label="SKU" hint="Unique code, e.g. HFL-20-TAN" {...text('sku')} data-autofocus />
        <SelectField
          id="lugWidthId"
          label={values.fitting === 'standard' ? 'Lug width' : 'Lug width (optional)'}
          placeholder="Choose…"
          options={options(lugWidths.data, values.lugWidthId)}
          {...select('lugWidthId')}
        />
        {values.fitting === 'proprietary' ? (
          <TextField id="optionLabel" label="Size shown to customers" placeholder="e.g. Small · 38–41mm" {...text('optionLabel')} />
        ) : null}
        <SelectField id="colorId" label="Colour" placeholder="None" options={options(colors.data, values.colorId)} {...select('colorId')} />
        <SelectField id="materialId" label="Material" placeholder="None" options={options(materials.data, values.materialId)} {...select('materialId')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="price" label="Price (₹)" inputMode="decimal" placeholder="2499" {...text('price')} />
        <TextField
          id="compareAtPrice"
          label="Original price (₹, optional)"
          inputMode="decimal"
          hint="Set it higher than the price to show a sale"
          {...text('compareAtPrice')}
        />
        <TextField
          id="stock"
          label={variant ? 'Stock' : 'Opening stock'}
          inputMode="numeric"
          hint={variant ? 'A change is saved to the stock history' : 'Recorded in the stock history'}
          {...text('stock')}
        />
        <TextField id="lowStockThreshold" label="Low-stock alert at" inputMode="numeric" {...text('lowStockThreshold')} />
      </div>

      <details className="rounded-lg border border-line p-4">
        <summary className="cursor-pointer text-sm font-medium">Size and fit details (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField id="strapLength" label="Strap length" placeholder="120/75 mm" {...text('strapLength')} />
          <TextField id="closureType" label="Closure" placeholder="Pin buckle" {...text('closureType')} />
          <TextField id="wristSizeMin" label="Wrist from (mm)" inputMode="numeric" {...text('wristSizeMin')} />
          <TextField id="wristSizeMax" label="Wrist to (mm)" inputMode="numeric" {...text('wristSizeMax')} />
        </div>
      </details>

      <ImageUploader
        label="Variant images (optional)"
        hint="Shown when this colour or size is picked; the product images are used otherwise."
        value={values.images}
        onChange={(images) => set('images', images)}
      />

      <ToggleField
        id="variantActive"
        label="Active"
        description="Inactive variants cannot be bought"
        checked={values.isActive}
        onChange={(checked) => set('isActive', checked)}
      />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {variant ? 'Save variant' : 'Add variant'}
        </Button>
      </div>
    </form>
  )
}

const optionText = (variant) =>
  [variant.colorId?.name, variant.optionLabel || variant.lugWidthId?.label, variant.materialId?.name].filter(Boolean).join(' · ') || '—'

/** The product's variants: add, edit, and switch them on or off. */
export default function VariantsPanel({ product }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState(null) // 'new' | variant
  const [toggling, setToggling] = useState(null)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'product', product._id] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['product'] })
  }

  const saved = (variant) => {
    refresh()
    toast.show(editing === 'new' ? `Variant ${variant.sku} added` : `Variant ${variant.sku} saved`)
    setEditing(null)
  }

  const toggle = async () => {
    await adminCatalogApi.setVariantStatus(toggling._id, !toggling.isActive)
    refresh()
    toast.show(`Variant ${toggling.sku} ${toggling.isActive ? 'deactivated' : 'activated'}`)
  }

  const columns = [
    {
      key: 'sku',
      header: 'SKU',
      render: (variant) => (
        <span className="flex items-center gap-3">
          <span className="size-9 shrink-0 overflow-hidden rounded-md bg-sand">
            {/* Like the store: the variant's own photo, else the product's main one. */}
            {variant.images?.[0] || product.images?.[0] ? (
              <img src={thumbnail(variant.images?.[0] || product.images[0])} alt="" className="size-full object-cover" />
            ) : null}
          </span>
          <span className="font-medium">{variant.sku}</span>
        </span>
      ),
    },
    { key: 'option', header: 'Option', render: optionText },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      render: (variant) => (
        <>
          <span className="font-medium">{formatPrice(variant.price)}</span>
          {variant.compareAtPrice > variant.price ? (
            <span className="block text-xs text-muted line-through">{formatPrice(variant.compareAtPrice)}</span>
          ) : null}
        </>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (variant) => (
        <span className={variant.stock === 0 ? 'font-medium text-sale' : variant.stock <= variant.lowStockThreshold ? 'font-medium text-cognac-dark' : ''}>
          {variant.stock}
        </span>
      ),
    },
    { key: 'isActive', header: 'Status', render: (variant) => <StatusPill active={variant.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (variant) => (
        <span className="flex justify-end gap-3 whitespace-nowrap text-sm">
          <button type="button" onClick={() => setEditing(variant)} className="font-medium underline-offset-2 hover:underline">
            Edit <span className="sr-only">{variant.sku}</span>
          </button>
          <button
            type="button"
            onClick={() => setToggling(variant)}
            className={`underline-offset-2 hover:underline ${variant.isActive ? 'text-sale' : 'text-forest'}`}
          >
            {variant.isActive ? 'Deactivate' : 'Activate'} <span className="sr-only">{variant.sku}</span>
          </button>
        </span>
      ),
    },
  ]

  return (
    <Panel
      title={`Variants (${product.variants.length})`}
      actions={
        <Button size="sm" onClick={() => setEditing('new')}>
          <Icon name="plus" className="size-4" />
          Add variant
        </Button>
      }
    >
      {product.variants.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center">
          <p className="font-medium">No variants yet</p>
          <p className="mt-1 text-sm text-muted">
            Add a variant for each colour and size you sell. The product appears in the store once it has an active variant.
          </p>
        </div>
      ) : (
        <div className="-mx-5 sm:-mx-6">
          <DataTable caption={`Variants of ${product.name}`} columns={columns} rows={product.variants} />
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        size="lg"
        title={editing === 'new' ? `Add a variant to ${product.name}` : `Edit ${editing?.sku ?? ''}`}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <VariantForm
            key={editing === 'new' ? 'new' : editing._id}
            product={product}
            variant={editing === 'new' ? null : editing}
            onSaved={saved}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Deactivate ${toggling?.sku}?` : `Activate ${toggling?.sku}?`}
        message={
          toggling?.isActive
            ? 'Customers can no longer buy it, and it is left out of prices and Find My Strap. Its stock and history are kept.'
            : 'Customers can buy it again.'
        }
        confirmLabel={toggling?.isActive ? 'Deactivate' : 'Activate'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(null)}
      />
    </Panel>
  )
}
