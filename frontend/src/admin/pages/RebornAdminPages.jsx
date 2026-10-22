import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { adminRebornApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { thumbnail } from '../../utils/images'
import {
  BOX_AND_PAPERS,
  DIAL_COLOURS,
  VINTAGE_GRADES,
  WATCH_CASE_MATERIALS,
  WATCH_CONDITIONS,
  WATCH_DIAL_SHAPES,
  WATCH_DISPLAY_TYPES,
  WATCH_FUNCTIONS,
  WATCH_GENDERS,
  WATCH_GLASS,
  WATCH_MOVEMENTS,
  WATCH_OCCASIONS,
  WATCH_STRAP_MATERIALS,
  labelOf,
} from '../../utils/watches'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput, SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { Modal } from '../components/Modal'
import PageHeader, { Panel, StatusPill } from '../components/PageHeader'
import { inputToPaise, paiseToInput, slugify } from '../format'
import { useCatalogList } from '../hooks/useCatalogLists'
import { useListParams } from '../hooks/useListParams'

/*
 * Watch Reborn back office (M11 Part 1): the watch list, the watch editor
 * (specifications, vintage report and dial-colour variants) and brands.
 */

const useMakers = () =>
  useQuery({ queryKey: ['admin', 'watchMakers'], queryFn: () => adminRebornApi.makers().then((envelope) => envelope.data), staleTime: 60 * 1000 })

function stockLabel(watch) {
  if (!watch.variantCount) return <span className="text-sale">No variants yet</span>
  if (!watch.stock) {
    if (watch.condition !== 'vintage') return <span className="text-sale">Sold out</span>
    // Stock set to 0 without a sale (a repair, say): the piece is hidden from the shop, not sold.
    return watch.sold ? <span className="text-sale">Sold</span> : <span className="text-muted" title="Stock is 0 without a sale: hidden from the shop">Off sale</span>
  }
  return watch.condition === 'vintage' ? 'Available' : `${watch.stock} in stock`
}

const WATCH_COLUMNS = [
  {
    key: 'name',
    header: 'Watch',
    render: (watch) => (
      <span className="flex items-center gap-3">
        <span className="size-11 shrink-0 overflow-hidden rounded-md bg-sand">
          {watch.image ? <img src={thumbnail(watch.image)} alt="" className="size-full object-cover" /> : null}
        </span>
        <span className="min-w-0">
          <Link to={`/admin/reborn/watches/${watch._id}`} className="font-medium hover:underline">
            {watch.name}
          </Link>
          <span className="block truncate text-xs text-muted">{watch.referenceNumber || watch.slug}</span>
        </span>
      </span>
    ),
  },
  { key: 'maker', header: 'Brand', render: (watch) => watch.maker?.name ?? '—' },
  {
    key: 'condition',
    header: 'Type',
    render: (watch) =>
      watch.condition === 'vintage' ? (
        <Badge tone="info">Vintage{watch.grade ? ` · ${labelOf(VINTAGE_GRADES, watch.grade)}` : ''}</Badge>
      ) : (
        <Badge tone="muted">New</Badge>
      ),
  },
  { key: 'fromPrice', header: 'Price', render: (watch) => (watch.fromPrice === null ? '—' : `From ${formatPrice(watch.fromPrice)}`) },
  { key: 'stock', header: 'Stock', render: stockLabel },
  { key: 'isActive', header: 'Status', render: (watch) => <StatusPill active={watch.isActive} /> },
]

export function WatchesAdminPage() {
  useDocumentTitle('Watches · Admin')
  const list = useListParams()
  const makers = useMakers()
  const params = {
    condition: list.get('condition'),
    makerId: list.get('maker'),
    search: list.get('search'),
    page: list.page,
    limit: 20,
  }
  const watches = useQuery({ queryKey: ['admin', 'watches', params], queryFn: () => adminRebornApi.watches(params), placeholderData: keepPreviousData })

  return (
    <div>
      <PageHeader
        title="Watches"
        description="Watch Reborn: new watches from the brands the store is an authorised dealer for, and single-piece vintage watches."
        actions={
          <Button size="sm" to="/admin/reborn/watches/new">
            <Icon name="plus" className="size-4" />
            Add watch
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search watches" placeholder="Name or reference" />
        <FilterSelect label="Type" value={params.condition} onChange={(value) => list.setFilter('condition', value)} options={WATCH_CONDITIONS} />
        <FilterSelect
          label="Brand"
          value={params.makerId}
          onChange={(value) => list.setFilter('maker', value)}
          options={(makers.data || []).map((maker) => ({ value: maker._id, label: maker.name }))}
        />
      </div>
      <DataTable
        caption="Watches"
        columns={WATCH_COLUMNS}
        rows={watches.data?.data}
        isLoading={watches.isLoading}
        error={watches.error}
        onRetry={watches.refetch}
        meta={watches.data?.meta}
        onPageChange={list.setPage}
        empty={{ title: 'No watches yet', text: 'Add a new or vintage watch to start Watch Reborn.' }}
      />
    </div>
  )
}

/** Checkboxes for a list of values (occasions, functions). */
function CheckboxGroup({ legend, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {options.map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-ink"
              checked={value.includes(option.value)}
              onChange={(event) => onChange(event.target.checked ? [...value, option.value] : value.filter((item) => item !== option.value))}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const asText = (value) => (value === null || value === undefined ? '' : String(value))
const asNumber = (text) => (String(text).trim() === '' ? null : Number(text))

const toForm = (watch) => {
  const specs = watch?.watch ?? {}
  const vintage = specs.vintage ?? {}
  return {
    name: watch?.name ?? '',
    slug: watch?.slug ?? '',
    condition: watch?.condition ?? 'new',
    shortDescription: watch?.shortDescription ?? '',
    description: watch?.description ?? '',
    images: watch?.images ?? [],
    isActive: watch?.isActive ?? true,
    isFeatured: watch?.isFeatured ?? false,
    isNewArrival: watch?.isNewArrival ?? false,
    makerId: specs.makerId?._id ?? specs.makerId ?? '',
    referenceNumber: specs.referenceNumber ?? '',
    gender: specs.gender ?? '',
    occasions: specs.occasions ?? [],
    collectionName: specs.collectionName ?? '',
    movement: specs.movement ?? '',
    displayType: specs.displayType ?? 'analog',
    functions: specs.functions ?? [],
    caseSizeMm: asText(specs.caseSizeMm),
    caseThicknessMm: asText(specs.caseThicknessMm),
    dialShape: specs.dialShape ?? 'round',
    caseMaterial: specs.caseMaterial ?? 'stainless-steel',
    glass: specs.glass ?? 'mineral',
    strapMaterial: specs.strapMaterial ?? '',
    strapColour: specs.strapColour ?? '',
    lugWidthId: specs.lugWidthId?._id ?? specs.lugWidthId ?? '',
    waterResistanceM: asText(specs.waterResistanceM),
    warrantyMonths: asText(specs.warrantyMonths ?? (watch ? 0 : 24)),
    countryOfOrigin: specs.countryOfOrigin ?? '',
    manufacturer: specs.manufacturer ?? '',
    year: asText(vintage.year),
    decade: vintage.decade ?? '',
    grade: vintage.grade ?? '',
    boxAndPapers: vintage.boxAndPapers ?? 'none',
    conditionReport: vintage.conditionReport ?? '',
    serviceHistory: vintage.serviceHistory ?? '',
    accuracy: vintage.accuracy ?? '',
    originalParts: vintage.originalParts ?? '',
    authenticatedBy: vintage.authenticatedBy ?? '',
    certificateNumber: vintage.certificateNumber ?? '',
    flawPhotos: (vintage.flawPhotos ?? []).map((photo) => photo.url),
    flawCaptions: Object.fromEntries((vintage.flawPhotos ?? []).map((photo) => [photo.url, photo.caption ?? ''])),
  }
}

const toPayload = (values, creating) => ({
  name: values.name.trim(),
  slug: values.slug.trim(),
  ...(creating ? { condition: values.condition } : {}),
  shortDescription: values.shortDescription.trim(),
  description: values.description.trim(),
  images: values.images,
  isActive: values.isActive,
  isFeatured: values.isFeatured,
  isNewArrival: values.isNewArrival,
  watch: {
    makerId: values.makerId,
    referenceNumber: values.referenceNumber.trim(),
    gender: values.gender,
    occasions: values.occasions,
    collectionName: values.collectionName.trim(),
    movement: values.movement,
    displayType: values.displayType,
    functions: values.functions,
    caseSizeMm: asNumber(values.caseSizeMm),
    caseThicknessMm: asNumber(values.caseThicknessMm),
    dialShape: values.dialShape,
    caseMaterial: values.caseMaterial,
    glass: values.glass,
    strapMaterial: values.strapMaterial,
    strapColour: values.strapColour.trim(),
    lugWidthId: values.lugWidthId || null,
    waterResistanceM: asNumber(values.waterResistanceM),
    warrantyMonths: asNumber(values.warrantyMonths) ?? 0,
    countryOfOrigin: values.countryOfOrigin.trim(),
    manufacturer: values.manufacturer.trim(),
    ...(values.condition === 'vintage'
      ? {
          vintage: {
            year: asNumber(values.year),
            decade: values.decade.trim(),
            grade: values.grade,
            boxAndPapers: values.boxAndPapers,
            conditionReport: values.conditionReport.trim(),
            serviceHistory: values.serviceHistory.trim(),
            accuracy: values.accuracy.trim(),
            originalParts: values.originalParts.trim(),
            authenticatedBy: values.authenticatedBy.trim(),
            certificateNumber: values.certificateNumber.trim(),
            flawPhotos: values.flawPhotos.map((url) => ({ url, caption: (values.flawCaptions[url] || '').trim() })),
          },
        }
      : {}),
  },
})

/**
 * Checked in the browser before saving; the API checks everything again.
 * Watch photos may be left empty once a dial colour has its own photos.
 */
const checkForm = (values, dialHasPhotos = false) => {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Enter the watch name'
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
  if (!values.description.trim()) errors.description = 'Write a description'
  if (!values.images.length && !dialHasPhotos) errors.images = 'Add at least one photo here, or on a dial colour below'
  if (!values.makerId) errors.makerId = 'Choose the brand'
  if (!values.gender) errors.gender = 'Choose men, women or unisex'
  if (!values.movement) errors.movement = 'Choose the movement'
  if (!values.strapMaterial) errors.strapMaterial = 'Choose the strap material'
  const size = Number(values.caseSizeMm)
  if (!(size >= 10 && size <= 70)) errors.caseSizeMm = 'Case size between 10 and 70 mm'
  if (values.condition === 'vintage' && !values.grade) errors.grade = 'Choose the condition grade'
  return errors
}

// API field errors use the payload's paths ("watch.vintage.grade"); the form uses the last part.
const fieldErrorsOf = (error) =>
  Object.fromEntries(Object.entries(error.fieldErrors || {}).map(([field, message]) => [field.split('.').pop(), message]))

function WatchForm({ watch, onSaved }) {
  const creating = !watch
  const makers = useMakers()
  const lugWidths = useCatalogList('lug-widths')
  const [values, setValues] = useState(() => toForm(watch))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const vintage = values.condition === 'vintage'

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })
  const select = (name, options, label, extra = {}) => (
    <SelectField id={`watch-${name}`} label={label} options={options} {...text(name)} {...extra} />
  )

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = checkForm(values, Boolean(watch?.variants?.some((variant) => variant.images?.length)))
    setErrors(found)
    if (Object.keys(found).length) return setFormError('Please fix the highlighted fields.')

    setSaving(true)
    try {
      const { data, message } = creating ? await adminRebornApi.createWatch(toPayload(values, true)) : await adminRebornApi.updateWatch(watch._id, toPayload(values, false))
      onSaved(data, message)
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  const makerOptions = (makers.data || []).filter((maker) => maker.isActive || maker._id === values.makerId).map((maker) => ({ value: maker._id, label: maker.name }))
  const lugOptions = (lugWidths.data || []).map((width) => ({ value: width._id, label: width.label }))

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem] xl:items-start">
        <div className="min-w-0 space-y-6">
          <Panel title="Basics">
            <div className="space-y-4">
              {creating ? (
                <fieldset>
                  <legend className="text-sm font-medium">New or vintage</legend>
                  <div className="mt-2 flex gap-5">
                    {WATCH_CONDITIONS.map((option) => (
                      <label key={option.value} className="flex items-center gap-2 text-sm">
                        <input type="radio" name="condition" className="size-4 accent-ink" checked={values.condition === option.value} onChange={() => set('condition', option.value)} />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <p className="text-sm text-ink-soft">
                  {vintage ? 'Vintage watch: one piece, with its condition report.' : 'New watch: one variant per dial colour.'}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="watch-name"
                  label="Watch name"
                  maxLength={120}
                  value={values.name}
                  error={errors.name}
                  onChange={(event) => {
                    const name = event.target.value
                    setValues((current) => ({ ...current, name, slug: creating && (!current.slug || current.slug === slugify(current.name)) ? slugify(name) : current.slug }))
                  }}
                />
                <TextField id="watch-slug" label="Address (slug)" hint="Its page will be /reborn/watch/your-slug" {...text('slug')} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {select('makerId', makerOptions, 'Brand', { placeholder: 'Choose…' })}
                <TextField id="watch-referenceNumber" label="Reference number" placeholder="e.g. NR1730KM01" {...text('referenceNumber')} />
              </div>
              <TextField id="watch-shortDescription" label="Short description (optional)" {...text('shortDescription')} />
              <TextAreaField id="watch-description" label="Description" rows={5} {...text('description')} />
            </div>
          </Panel>

          <Panel title="Photos">
            <ImageUploader
              label="Watch photos"
              hint="Photos shared by every dial colour (box, case back). A dial's own photos go on the dial colour below; then these can stay empty."
              value={values.images}
              onChange={(images) => set('images', images)}
              error={errors.images}
            />
          </Panel>

          <Panel title="Specifications">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                {select('gender', WATCH_GENDERS, 'Gender', { placeholder: 'Choose…' })}
                {select('movement', WATCH_MOVEMENTS, 'Movement', { placeholder: 'Choose…' })}
                {select('displayType', WATCH_DISPLAY_TYPES, 'Display')}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField id="watch-caseSizeMm" label="Case size (mm)" inputMode="decimal" {...text('caseSizeMm')} />
                <TextField id="watch-caseThicknessMm" label="Thickness (mm, optional)" inputMode="decimal" {...text('caseThicknessMm')} />
                {select('dialShape', WATCH_DIAL_SHAPES, 'Dial shape')}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {select('caseMaterial', WATCH_CASE_MATERIALS, 'Case material')}
                {select('glass', WATCH_GLASS, 'Glass')}
                <TextField id="watch-waterResistanceM" label="Water resistance (m)" inputMode="numeric" {...text('waterResistanceM')} />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {select('strapMaterial', WATCH_STRAP_MATERIALS, 'Strap material', { placeholder: 'Choose…' })}
                <TextField id="watch-strapColour" label="Strap colour" placeholder="e.g. Silver" {...text('strapColour')} />
                {select('lugWidthId', lugOptions, 'Lug width', { placeholder: 'Not known', hint: 'Finds the straps that fit it' })}
              </div>
              <CheckboxGroup legend="Occasions" options={WATCH_OCCASIONS} value={values.occasions} onChange={(occasions) => set('occasions', occasions)} />
              <CheckboxGroup legend="Functions" options={WATCH_FUNCTIONS} value={values.functions} onChange={(functions) => set('functions', functions)} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="watch-collectionName" label="Collection (optional)" placeholder="e.g. Karishma" {...text('collectionName')} />
                <TextField id="watch-countryOfOrigin" label="Country of origin" {...text('countryOfOrigin')} />
              </div>
              <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
                <TextField id="watch-warrantyMonths" label="Warranty (months)" inputMode="numeric" {...text('warrantyMonths')} />
                <TextField id="watch-manufacturer" label="Manufacturer name and address" {...text('manufacturer')} />
              </div>
            </div>
          </Panel>

          {vintage ? (
            <Panel title="Vintage condition report">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  {select('grade', VINTAGE_GRADES, 'Condition grade', {
                    placeholder: 'Choose…',
                    hint: VINTAGE_GRADES.find((grade) => grade.value === values.grade)?.meaning,
                  })}
                  <TextField id="watch-year" label="Year (if known)" inputMode="numeric" {...text('year')} />
                  <TextField id="watch-decade" label="Or decade" placeholder="e.g. 1970s" {...text('decade')} />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {select('boxAndPapers', BOX_AND_PAPERS, 'Box and papers')}
                  <TextField id="watch-accuracy" label="Accuracy" placeholder="+8 s/day, measured 12 Oct" {...text('accuracy')} />
                  <TextField id="watch-certificateNumber" label="Certificate number" {...text('certificateNumber')} />
                </div>
                <TextAreaField id="watch-conditionReport" label="Condition report" rows={4} hint="Case, dial, hands, crystal, crown, bracelet: describe every mark." {...text('conditionReport')} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField id="watch-serviceHistory" label="Service history" {...text('serviceHistory')} />
                  <TextField id="watch-originalParts" label="Original and replaced parts" {...text('originalParts')} />
                </div>
                <TextField id="watch-authenticatedBy" label="Checked by" {...text('authenticatedBy')} />
                <ImageUploader label="Flaw close-ups" value={values.flawPhotos} onChange={(photos) => set('flawPhotos', photos)} max={12} hint="Photograph every mark mentioned in the report." />
                {values.flawPhotos.map((url, index) => (
                  <TextField
                    key={url}
                    id={`watch-flaw-${index}`}
                    label={`Caption for close-up ${index + 1}`}
                    value={values.flawCaptions[url] || ''}
                    onChange={(event) => set('flawCaptions', { ...values.flawCaptions, [url]: event.target.value })}
                  />
                ))}
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Status">
            <div className="space-y-4">
              <ToggleField id="watch-isActive" label="On sale" description="Hidden from the shop when off" checked={values.isActive} onChange={(value) => set('isActive', value)} />
              <ToggleField id="watch-isFeatured" label="Featured" checked={values.isFeatured} onChange={(value) => set('isFeatured', value)} />
              <ToggleField id="watch-isNewArrival" label="New arrival" checked={values.isNewArrival} onChange={(value) => set('isNewArrival', value)} />
            </div>
          </Panel>
          <Button type="submit" size="lg" className="w-full" loading={saving}>
            {creating ? 'Add watch' : 'Save watch'}
          </Button>
        </div>
      </div>
    </form>
  )
}

const variantForm = (variant) => ({
  sku: variant?.sku ?? '',
  dialColour: variant?.dialColour ?? '',
  price: paiseToInput(variant?.price),
  compareAtPrice: paiseToInput(variant?.compareAtPrice),
  stock: asText(variant?.stock ?? 1),
  images: variant?.images ?? [],
})

function VariantForm({ watch, variant, onSaved, onCancel }) {
  const vintage = watch.condition === 'vintage'
  const [values, setValues] = useState(() => variantForm(variant))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const text = (name) => ({
    value: values[name],
    onChange: (event) => setValues((current) => ({ ...current, [name]: event.target.value })),
    error: errors[name],
  })

  const submit = async (event) => {
    event.preventDefault()
    const price = inputToPaise(values.price)
    const mrp = values.compareAtPrice.trim() ? inputToPaise(values.compareAtPrice) : null
    const stock = Number(values.stock)
    const found = {}
    if (!/^[A-Za-z0-9_-]{2,40}$/.test(values.sku.trim())) found.sku = '2 to 40 letters, numbers or hyphens'
    if (!price) found.price = 'Enter the price in rupees'
    if (mrp !== null && (!mrp || mrp < price)) found.compareAtPrice = 'MRP must be at least the price'
    if (!Number.isInteger(stock) || stock < 0 || (vintage && stock > 1)) found.stock = vintage ? 'A vintage piece: 0 or 1' : 'A whole number'
    setErrors(found)
    if (Object.keys(found).length) return

    const body = { sku: values.sku.trim(), dialColour: values.dialColour || null, price, compareAtPrice: mrp, stock, images: values.images }
    setSaving(true)
    setFormError('')
    try {
      const { data, message } = variant ? await adminRebornApi.updateVariant(variant._id, body) : await adminRebornApi.addVariant(watch._id, body)
      onSaved(data, message)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="variant-sku" label="SKU" {...text('sku')} />
        <SelectField id="variant-dialColour" label="Dial colour" options={DIAL_COLOURS} placeholder="Not set" {...text('dialColour')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField id="variant-price" label="Price (₹)" inputMode="decimal" {...text('price')} />
        <TextField id="variant-compareAtPrice" label="MRP (₹, optional)" inputMode="decimal" {...text('compareAtPrice')} />
        <TextField id="variant-stock" label={vintage ? 'Available (0 or 1)' : 'Stock'} inputMode="numeric" {...text('stock')} />
      </div>
      <ImageUploader label="Photos of this dial (optional)" value={values.images} onChange={(images) => setValues((current) => ({ ...current, images }))} max={6} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving}>
          {variant ? 'Save variant' : 'Add variant'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function VariantsPanel({ watch, onChanged }) {
  const toast = useToast()
  const [editing, setEditing] = useState(null) // { variant? }
  const vintage = watch.condition === 'vintage'
  const canAdd = !vintage || watch.variants.length === 0

  const toggle = async (variant) => {
    try {
      const { data } = await adminRebornApi.setVariantStatus(variant._id, !variant.isActive)
      onChanged(data)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <Panel
      title={vintage ? 'The piece' : 'Dial colours'}
      actions={
        canAdd ? (
          <Button size="sm" onClick={() => setEditing({})}>
            <Icon name="plus" className="size-4" />
            {vintage ? 'Add price and stock' : 'Add dial colour'}
          </Button>
        ) : null
      }
    >
      {watch.variants.length ? (
        <ul className="divide-y divide-line">
          {watch.variants.map((variant) => {
            const dial = DIAL_COLOURS.find((colour) => colour.value === variant.dialColour)
            return (
              <li key={variant._id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="size-6 shrink-0 rounded-full border border-line" style={{ background: dial?.hex ?? 'transparent' }} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-medium">{dial?.label ?? 'No dial colour'}</span>
                  <span className="block text-xs text-muted">
                    {variant.sku} · {formatPrice(variant.price)}
                    {variant.compareAtPrice ? ` (MRP ${formatPrice(variant.compareAtPrice)})` : ''} · {vintage ? (variant.stock ? 'Available' : variant.sold ? 'Sold' : 'Off sale, hidden from the shop') : `${variant.stock} in stock`}
                  </span>
                </span>
                <StatusPill active={variant.isActive} />
                <Button size="sm" variant="outline" onClick={() => setEditing({ variant })}>
                  Edit <span className="sr-only">{variant.sku}</span>
                </Button>
                <Button size="sm" variant="outline" onClick={() => toggle(variant)}>
                  {variant.isActive ? 'Hide' : 'Show'} <span className="sr-only">{variant.sku}</span>
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">{vintage ? 'Add its price to put it on sale.' : 'Add at least one dial colour with its price and stock to put it on sale.'}</p>
      )}
      <Modal open={Boolean(editing)} title={editing?.variant ? `Edit ${editing.variant.sku}` : vintage ? 'Price and stock' : 'Add dial colour'} onClose={() => setEditing(null)}>
        {editing ? (
          <VariantForm
            watch={watch}
            variant={editing.variant}
            onCancel={() => setEditing(null)}
            onSaved={(data, message) => {
              onChanged(data)
              toast.show(message)
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>
    </Panel>
  )
}

export function WatchEditorPage() {
  const { id } = useParams()
  const creating = id === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const watch = useQuery({ queryKey: ['admin', 'watch', id], queryFn: () => adminRebornApi.watch(id).then((envelope) => envelope.data), enabled: !creating })
  useDocumentTitle(creating ? 'Add watch · Admin' : `${watch.data?.name ?? 'Watch'} · Admin`)
  const back = { to: '/admin/reborn/watches', label: 'All watches' }

  const saved = (data, message) => {
    queryClient.setQueryData(['admin', 'watch', data._id], data)
    queryClient.invalidateQueries({ queryKey: ['admin', 'watches'] })
    toast.show(message)
    if (creating) navigate(`/admin/reborn/watches/${data._id}`, { replace: true })
  }

  if (!creating && watch.isError) {
    return (
      <div>
        <PageHeader title="Watch" back={back} />
        <ErrorState error={watch.error} onRetry={watch.error?.status === 404 ? undefined : watch.refetch} />
      </div>
    )
  }
  if (!creating && watch.isLoading) {
    return (
      <div>
        <PageHeader title="Watch" back={back} />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        back={back}
        title={creating ? 'Add watch' : watch.data.name}
        description={creating ? 'Fill in the details, save, then add its dial colours (or, for vintage, its price).' : undefined}
      />
      <div className="space-y-6">
        <WatchForm key={watch.data?._id ?? 'new'} watch={creating ? null : watch.data} onSaved={saved} />
        {!creating ? <VariantsPanel watch={watch.data} onChanged={(data) => queryClient.setQueryData(['admin', 'watch', data._id], data)} /> : null}
      </div>
    </div>
  )
}

const makerForm = (maker) => ({
  name: maker?.name ?? '',
  slug: maker?.slug ?? '',
  description: maker?.description ?? '',
  countryOfOrigin: maker?.countryOfOrigin ?? '',
  isAuthorised: maker?.isAuthorised ?? true,
  logo: maker?.logo ? [maker.logo] : [],
  banner: maker?.banner ? [maker.banner] : [],
  tileImage: maker?.tileImage ? [maker.tileImage] : [],
  sortOrder: asText(maker?.sortOrder ?? 0),
})

function MakerForm({ maker, onSaved, onCancel }) {
  const [values, setValues] = useState(() => makerForm(maker))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }))
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    const found = {}
    if (!values.name.trim()) found.name = 'Enter the brand name'
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) found.slug = 'Use lowercase letters, numbers and hyphens'
    setErrors(found)
    if (Object.keys(found).length) return
    const body = {
      name: values.name.trim(),
      slug: values.slug,
      description: values.description.trim(),
      countryOfOrigin: values.countryOfOrigin.trim(),
      isAuthorised: values.isAuthorised,
      logo: values.logo[0] ?? '',
      banner: values.banner[0] ?? '',
      tileImage: values.tileImage[0] ?? '',
      sortOrder: Number(values.sortOrder) || 0,
    }
    setSaving(true)
    setFormError('')
    try {
      const { data, message } = maker ? await adminRebornApi.updateMaker(maker._id, body) : await adminRebornApi.createMaker(body)
      onSaved(data, message)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="maker-name"
          label="Brand name"
          value={values.name}
          error={errors.name}
          onChange={(event) => {
            const name = event.target.value
            setValues((current) => ({ ...current, name, slug: !maker && (!current.slug || current.slug === slugify(current.name)) ? slugify(name) : current.slug }))
          }}
        />
        <TextField id="maker-slug" label="Address (slug)" {...text('slug')} />
      </div>
      <TextAreaField id="maker-description" label="About the brand" rows={3} {...text('description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="maker-countryOfOrigin" label="Country of origin" {...text('countryOfOrigin')} />
        <TextField id="maker-sortOrder" label="Order in lists" inputMode="numeric" {...text('sortOrder')} />
      </div>
      <ToggleField
        id="maker-isAuthorised"
        label="Authorised dealer"
        description="New watches show the brand's official warranty. Turn off for brands sold only as vintage."
        checked={values.isAuthorised}
        onChange={(value) => set('isAuthorised', value)}
      />
      <ImageUploader label="Logo (with the brand's permission)" value={values.logo} onChange={(images) => set('logo', images)} max={1} />
      <ImageUploader label="Banner" hint="Across the top of the brand's page." value={values.banner} onChange={(images) => set('banner', images)} max={1} />
      <ImageUploader
        label="Tile photo"
        hint="On the brand's tile on the Watch Reborn home: one watch, on the right. Without one, the brand's newest watch photo is used. Only photos you may use."
        value={values.tileImage}
        onChange={(images) => set('tileImage', images)}
        max={1}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving}>
          {maker ? 'Save brand' : 'Add brand'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function WatchMakersPage() {
  useDocumentTitle('Watch brands · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const makers = useMakers()
  const [editing, setEditing] = useState(null) // { maker? }
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'watchMakers'] })

  const toggle = async (maker) => {
    try {
      await adminRebornApi.setMakerStatus(maker._id, !maker.isActive)
      refresh()
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  const columns = [
    { key: 'name', header: 'Brand', render: (maker) => <span className="font-medium">{maker.name}</span> },
    { key: 'isAuthorised', header: 'Sold as', render: (maker) => (maker.isAuthorised ? <Badge tone="new">Authorised dealer</Badge> : <Badge tone="muted">Vintage only</Badge>) },
    { key: 'countryOfOrigin', header: 'Country', render: (maker) => maker.countryOfOrigin || '—' },
    { key: 'isActive', header: 'Status', render: (maker) => <StatusPill active={maker.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (maker) => (
        <span className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing({ maker })}>
            Edit <span className="sr-only">{maker.name}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => toggle(maker)}>
            {maker.isActive ? 'Hide' : 'Show'} <span className="sr-only">{maker.name}</span>
          </Button>
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Watch brands"
        description="The brands of Watch Reborn. Mark the ones the store is an authorised dealer for."
        actions={
          <Button size="sm" onClick={() => setEditing({})}>
            <Icon name="plus" className="size-4" />
            Add brand
          </Button>
        }
      />
      <DataTable
        caption="Watch brands"
        columns={columns}
        rows={makers.data}
        isLoading={makers.isLoading}
        error={makers.error}
        onRetry={makers.refetch}
        empty={{ title: 'No brands yet', text: 'Add the brands you sell.' }}
      />
      <Modal open={Boolean(editing)} title={editing?.maker ? `Edit ${editing.maker.name}` : 'Add brand'} onClose={() => setEditing(null)}>
        {editing ? (
          <MakerForm
            maker={editing.maker}
            onCancel={() => setEditing(null)}
            onSaved={(data, message) => {
              refresh()
              toast.show(message)
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}
