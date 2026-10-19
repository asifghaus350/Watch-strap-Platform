import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminPromotionApi } from '../../api/endpoints'
import { Badge, Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import DownloadCsvButton from '../components/DownloadCsvButton'
import { FilterSelect, SearchInput, SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { inputToPaise, paiseToInput, shiftDay, todayInIndia } from '../format'
import { useCatalogList } from '../hooks/useCatalogLists'
import { useListParams } from '../hooks/useListParams'
import { APPLIES_TO } from '../../utils/watches'

/** Each offer type, how it reads, and the settings it needs. */
const TYPES = {
  second_item_discount: { label: 'Second strap discount', help: 'In every pair of straps, the cheaper one gets a percentage off.' },
  buy_x_get_y: { label: 'Buy X, get Y', help: 'In every group of X + Y straps, the Y cheapest get a percentage off (100% = free).' },
  bundle: { label: 'Bundle price', help: 'Every group of N straps costs one fixed price.' },
  signup: { label: 'First order offer', help: 'A percentage off a signed-in customer’s first order.' },
  free_shipping: { label: 'Free delivery', help: 'No delivery charge on orders that qualify.' },
  free_gift: { label: 'Free gift', help: 'One strap added free to orders that qualify, while it is in stock.' },
}

const STATE_TONES = { live: 'new', scheduled: 'info', ended: 'muted', off: 'muted' }
const STATE_LABELS = { live: 'Live', scheduled: 'Scheduled', ended: 'Ended', off: 'Off' }

/** "20% off the cheaper strap in each pair", for the list. */
const describe = (promotion) => {
  switch (promotion.type) {
    case 'second_item_discount':
      return `${promotion.percentOff}% off the second strap`
    case 'buy_x_get_y':
      return `Buy ${promotion.buyQuantity}, get ${promotion.getQuantity} ${promotion.percentOff === 100 ? 'free' : `${promotion.percentOff}% off`}`
    case 'bundle':
      return `Any ${promotion.bundleSize} for ${formatPrice(promotion.bundlePrice)}`
    case 'signup':
      return `${promotion.percentOff}% off the first order${promotion.maxDiscount ? `, up to ${formatPrice(promotion.maxDiscount)}` : ''}`
    case 'free_shipping':
      return 'Free delivery'
    case 'free_gift':
      return `Free ${promotion.giftVariantId?.productId?.name ?? 'gift'}${promotion.giftVariantId?.sku ? ` (${promotion.giftVariantId.sku})` : ''}`
    default:
      return promotion.type
  }
}

/** A date as <input type="datetime-local"> in the viewer's time zone. */
const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16)
}

const idOf = (value) => (value && typeof value === 'object' ? value._id : value)
const count = (value) => (value === null || value === undefined ? '' : String(value))

const toForm = (promotion) => ({
  name: promotion?.name ?? '',
  title: promotion?.title ?? '',
  description: promotion?.description ?? '',
  type: promotion?.type ?? 'second_item_discount',
  appliesTo: promotion?.appliesTo ?? 'straps',
  percentOff: count(promotion?.percentOff),
  buyQuantity: count(promotion?.buyQuantity ?? (promotion ? null : 2)),
  getQuantity: count(promotion?.getQuantity ?? (promotion ? null : 1)),
  bundleSize: count(promotion?.bundleSize ?? (promotion ? null : 3)),
  bundlePrice: paiseToInput(promotion?.bundlePrice),
  maxDiscount: paiseToInput(promotion?.maxDiscount),
  minSubtotal: promotion?.minSubtotal ? paiseToInput(promotion.minSubtotal) : '',
  giftSku: promotion?.giftVariantId?.sku ?? '',
  giftVariantId: idOf(promotion?.giftVariantId) ?? '',
  categoryIds: (promotion?.scope?.categoryIds ?? []).map(idOf),
  collectionIds: (promotion?.scope?.collectionIds ?? []).map(idOf),
  productIds: (promotion?.scope?.productIds ?? []).map(idOf),
  startAt: toLocalInput(promotion?.startAt),
  endAt: toLocalInput(promotion?.endAt),
  priority: count(promotion?.priority ?? 10),
  usageLimit: count(promotion?.usageLimit),
  perCustomerLimit: count(promotion?.perCustomerLimit),
  isActive: promotion?.isActive ?? true,
})

const whole = (text, min, max) => {
  const value = Number(text)
  return String(text).trim() !== '' && Number.isInteger(value) && value >= min && value <= max
}

const validate = (values) => {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Give the offer a name'
  if (!values.title.trim()) errors.title = 'Write what customers will see'
  const { type } = values
  if (['second_item_discount', 'signup'].includes(type) && !whole(values.percentOff, 1, 100)) errors.percentOff = 'Enter 1 to 100'
  if (type === 'buy_x_get_y') {
    if (!whole(values.buyQuantity, 1, 10)) errors.buyQuantity = 'Enter 1 to 10'
    if (!whole(values.getQuantity, 1, 10)) errors.getQuantity = 'Enter 1 to 10'
    if (values.percentOff !== '' && !whole(values.percentOff, 1, 100)) errors.percentOff = 'Enter 1 to 100, or leave empty for free'
  }
  if (type === 'bundle') {
    if (!whole(values.bundleSize, 2, 10)) errors.bundleSize = 'Enter 2 to 10'
    const price = inputToPaise(values.bundlePrice)
    if (!price || Number.isNaN(price)) errors.bundlePrice = 'Enter the bundle price'
  }
  if (type === 'signup' && values.maxDiscount !== '' && Number.isNaN(inputToPaise(values.maxDiscount))) errors.maxDiscount = 'Enter an amount'
  if (type === 'free_gift' && !values.giftVariantId) errors.giftSku = 'Find the gift by its SKU'
  if (values.minSubtotal !== '' && Number.isNaN(inputToPaise(values.minSubtotal))) errors.minSubtotal = 'Enter an amount'
  if (!whole(values.priority, 0, 100)) errors.priority = 'Enter 0 to 100'
  if (values.usageLimit !== '' && !whole(values.usageLimit, 1, 1000000)) errors.usageLimit = 'Enter a whole number, or leave empty'
  if (values.perCustomerLimit !== '' && !whole(values.perCustomerLimit, 1, 100)) errors.perCustomerLimit = 'Enter 1 to 100, or leave empty'
  if (values.startAt && values.endAt && new Date(values.endAt) <= new Date(values.startAt)) errors.endAt = 'The end must be after the start'
  return errors
}

const toPayload = (values) => {
  const number = (text) => (String(text).trim() === '' ? null : Number(text))
  return {
    name: values.name.trim(),
    title: values.title.trim(),
    description: values.description.trim(),
    type: values.type,
    appliesTo: values.appliesTo,
    percentOff: number(values.percentOff),
    buyQuantity: number(values.buyQuantity),
    getQuantity: number(values.getQuantity),
    bundleSize: number(values.bundleSize),
    bundlePrice: inputToPaise(values.bundlePrice),
    maxDiscount: inputToPaise(values.maxDiscount),
    minSubtotal: inputToPaise(values.minSubtotal) ?? 0,
    giftVariantId: values.giftVariantId || null,
    scope: { categoryIds: values.categoryIds, collectionIds: values.collectionIds, productIds: values.productIds },
    startAt: values.startAt ? new Date(values.startAt).toISOString() : null,
    endAt: values.endAt ? new Date(values.endAt).toISOString() : null,
    priority: Number(values.priority),
    usageLimit: number(values.usageLimit),
    perCustomerLimit: number(values.perCustomerLimit),
    isActive: values.isActive,
  }
}

function ScopePicker({ values, onChange }) {
  const categories = useCatalogList('categories')
  const collections = useCatalogList('collections')
  const everything = !values.categoryIds.length && !values.collectionIds.length && !values.productIds.length

  const toggle = (key, id) =>
    onChange(key, values[key].includes(id) ? values[key].filter((item) => item !== id) : [...values[key], id])

  const group = (legend, key, options) => (
    <fieldset>
      <legend className="text-xs font-medium uppercase tracking-wide text-muted">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option._id}
            className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
              values[key].includes(option._id) ? 'border-ink bg-paper' : 'border-line hover:border-ink/40'
            }`}
          >
            <input type="checkbox" checked={values[key].includes(option._id)} onChange={() => toggle(key, option._id)} className="size-4 accent-ink" />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  )

  return (
    <div className="space-y-3 rounded-lg border border-line p-4">
      <p className="text-sm font-medium">
        Applies to: <span className="font-normal text-ink-soft">{everything ? 'every strap' : 'the straps chosen below'}</span>
      </p>
      {group('Strap types and devices', 'categoryIds', (categories.data || []).filter((item) => item.isActive))}
      {group('Collections', 'collectionIds', (collections.data || []).filter((item) => item.isActive))}
      {values.productIds.length ? (
        <p className="text-xs text-muted">Also {values.productIds.length} product(s) chosen through the API.</p>
      ) : null}
      <p className="text-xs text-muted">Choose none to include every strap.</p>
    </div>
  )
}

function GiftPicker({ values, error, onFound }) {
  const [sku, setSku] = useState(values.giftSku)
  const [state, setState] = useState({ busy: false, message: values.giftVariantId ? `Gift: ${values.giftSku}` : '' })

  const find = async () => {
    if (!sku.trim()) return
    setState({ busy: true, message: '' })
    try {
      const { data } = await adminPromotionApi.variantBySku(sku.trim().toUpperCase())
      onFound(data)
      setState({ busy: false, message: `Gift: ${data.productId?.name} (${data.sku}), ${data.stock} in stock` })
    } catch (err) {
      onFound(null)
      setState({ busy: false, message: err.status === 404 ? 'No variant with that SKU' : err.message })
    }
  }

  return (
    <div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="giftSku"
            label="Gift SKU"
            placeholder="PNL-16-BLACK"
            value={sku}
            error={error}
            onChange={(event) => setSku(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                find()
              }
            }}
          />
        </div>
        <Button type="button" variant="outline" onClick={find} loading={state.busy} className={error ? 'mb-7' : ''}>
          Find
        </Button>
      </div>
      {state.message ? <p className="mt-1.5 text-xs text-muted">{state.message}</p> : null}
    </div>
  )
}

function PromotionForm({ promotion, onSaved, onCancel }) {
  const [values, setValues] = useState(() => toForm(promotion))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })
  const { type } = values

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return setFormError('Please fix the highlighted fields.')

    setSaving(true)
    try {
      const { data } = promotion
        ? await adminPromotionApi.update(promotion._id, toPayload(values))
        : await adminPromotionApi.create(toPayload(values))
      onSaved(data, !promotion)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="promoName" label="Name (admin only)" placeholder="Monsoon pair deal" maxLength={80} {...text('name')} data-autofocus />
        <TextField id="promoTitle" label="What customers see" placeholder="Buy 2 straps, get 20% off the second" maxLength={80} {...text('title')} />
      </div>
      <TextAreaField id="promoDescription" label="Details (optional)" rows={2} maxLength={300} {...text('description')} />

      <div>
        <SelectField
          id="promoType"
          label="Type of offer"
          value={type}
          onChange={(event) => set('type', event.target.value)}
          options={Object.entries(TYPES).map(([value, { label }]) => ({ value, label }))}
        />
        <p className="mt-1.5 text-xs text-muted">{TYPES[type].help}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {['second_item_discount', 'signup'].includes(type) ? <TextField id="percentOff" label="Percent off" inputMode="numeric" placeholder="20" {...text('percentOff')} /> : null}
        {type === 'buy_x_get_y' ? (
          <>
            <TextField id="buyQuantity" label="Buy (X)" inputMode="numeric" {...text('buyQuantity')} />
            <TextField id="getQuantity" label="Get (Y)" inputMode="numeric" {...text('getQuantity')} />
            <TextField id="percentOff" label="Percent off Y" inputMode="numeric" placeholder="100" hint="Empty = free" {...text('percentOff')} />
          </>
        ) : null}
        {type === 'bundle' ? (
          <>
            <TextField id="bundleSize" label="Straps in a bundle" inputMode="numeric" {...text('bundleSize')} />
            <TextField id="bundlePrice" label="Bundle price (₹)" inputMode="decimal" placeholder="4999" {...text('bundlePrice')} />
          </>
        ) : null}
        {type === 'signup' ? <TextField id="maxDiscount" label="Most it takes off (₹, optional)" inputMode="decimal" {...text('maxDiscount')} /> : null}
        <TextField
          id="minSubtotal"
          label="Minimum spend (₹, optional)"
          inputMode="decimal"
          hint="On the products the offer covers"
          {...text('minSubtotal')}
        />
        <SelectField
          id="appliesTo"
          label="Works on"
          hint="Watch Reborn watches, straps, or both"
          options={APPLIES_TO}
          value={values.appliesTo}
          onChange={(event) => set('appliesTo', event.target.value)}
        />
      </div>

      {type === 'free_gift' ? (
        <GiftPicker
          values={values}
          error={errors.giftSku}
          onFound={(variant) => {
            set('giftVariantId', variant?._id ?? '')
            set('giftSku', variant?.sku ?? '')
          }}
        />
      ) : null}

      <ScopePicker values={values} onChange={set} />

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField id="promoStart" label="Starts (optional)" type="datetime-local" {...text('startAt')} />
        <TextField id="promoEnd" label="Ends (optional)" type="datetime-local" {...text('endAt')} />
        <TextField id="priority" label="Priority" inputMode="numeric" hint="Lower wins a tie" {...text('priority')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="usageLimit" label="Total uses (optional)" inputMode="numeric" hint="Orders in all; empty for no limit" {...text('usageLimit')} />
        <TextField id="perCustomerLimit" label="Uses per customer (optional)" inputMode="numeric" hint="Empty for no limit" {...text('perCustomerLimit')} />
      </div>

      <ToggleField
        id="promoActive"
        label="On"
        description="Off offers never apply, even between their dates"
        checked={values.isActive}
        onChange={(checked) => set('isActive', checked)}
      />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {promotion ? 'Save offer' : 'Create offer'}
        </Button>
      </div>
    </form>
  )
}

/** Which orders used which offer in a period, as CSV. */
function UsageExport({ promotions, onDone }) {
  const today = todayInIndia()
  const [values, setValues] = useState({ from: shiftDay(today, -29), to: today, promotionId: '' })
  const set = (name) => (event) => setValues({ ...values, [name]: event.target.value })

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">One row for each offer an order used, with the discount it gave. Days are Indian calendar days.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="usageFrom" label="From" type="date" max={values.to} value={values.from} onChange={set('from')} />
        <TextField id="usageTo" label="To" type="date" min={values.from} max={today} value={values.to} onChange={set('to')} />
      </div>
      <SelectField
        id="usagePromotion"
        label="Offer"
        value={values.promotionId}
        onChange={set('promotionId')}
        placeholder="Every offer"
        options={promotions.map((promotion) => ({ value: promotion._id, label: promotion.name }))}
      />
      <div className="flex justify-end">
        <DownloadCsvButton kind="promotion-usage" params={values} label="Download CSV" size="md" onDone={onDone} />
      </div>
    </div>
  )
}

export default function PromotionsPage() {
  useDocumentTitle('Promotions · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [editing, setEditing] = useState(null) // 'new' | promotion
  const [exporting, setExporting] = useState(false)
  const [toggling, setToggling] = useState(null)

  const params = { search: list.get('search'), type: list.get('type'), state: list.get('state'), page: list.page, limit: 20 }
  const promotions = useQuery({
    queryKey: ['admin', 'promotions', params],
    queryFn: () => adminPromotionApi.list(params),
    placeholderData: keepPreviousData,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'promotions'] })
    // The cart and product pages show live offers.
    queryClient.invalidateQueries({ queryKey: ['promotions'] })
    queryClient.invalidateQueries({ queryKey: ['cart'] })
  }

  const columns = [
    {
      key: 'offer',
      header: 'Offer',
      render: (promotion) => (
        <button type="button" onClick={() => setEditing(promotion)} className="text-left">
          <span className="block font-medium hover:underline">{promotion.name}</span>
          <span className="block max-w-72 text-xs text-muted">{promotion.title}</span>
        </button>
      ),
    },
    {
      key: 'deal',
      header: 'Deal',
      render: (promotion) => (
        <>
          <span className="block">{describe(promotion)}</span>
          <span className="block text-xs text-muted">
            {TYPES[promotion.type]?.label}
            {promotion.minSubtotal ? ` · over ${formatPrice(promotion.minSubtotal)}` : ''}
          </span>
        </>
      ),
    },
    {
      key: 'dates',
      header: 'When',
      render: (promotion) => (
        <span className="text-xs text-muted">
          {promotion.startAt || promotion.endAt
            ? `${promotion.startAt ? formatDateTime(promotion.startAt) : 'Now'} – ${promotion.endAt ? formatDateTime(promotion.endAt) : 'no end'}`
            : 'Always'}
        </span>
      ),
    },
    {
      key: 'usage',
      header: 'Used',
      align: 'right',
      render: (promotion) => (
        <>
          <span className="block whitespace-nowrap">
            {promotion.usage.orders} {promotion.usage.orders === 1 ? 'order' : 'orders'}
          </span>
          {promotion.usageLimit ? (
            <span className={`block text-xs ${promotion.usedCount >= promotion.usageLimit ? 'text-sale' : 'text-muted'}`}>
              {promotion.usedCount >= promotion.usageLimit ? 'Used up' : `${promotion.usedCount} of ${promotion.usageLimit} uses`}
            </span>
          ) : null}
          {promotion.perCustomerLimit ? <span className="block text-xs text-muted">{promotion.perCustomerLimit} per customer</span> : null}
          {promotion.usage.discount ? <span className="block text-xs text-muted">{formatPrice(promotion.usage.discount)} off</span> : null}
        </>
      ),
    },
    {
      key: 'state',
      header: 'State',
      render: (promotion) => <Badge tone={STATE_TONES[promotion.state]}>{STATE_LABELS[promotion.state]}</Badge>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (promotion) => (
        <div className="flex justify-end gap-2 whitespace-nowrap">
          <Button size="sm" variant="outline" onClick={() => setEditing(promotion)}>
            Edit <span className="sr-only">{promotion.name}</span>
          </Button>
          <Button size="sm" variant="outline" className="min-w-[5.5rem]" onClick={() => setToggling(promotion)}>
            {promotion.isActive ? 'Turn off' : 'Turn on'} <span className="sr-only">{promotion.name}</span>
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Promotions"
        description="Automatic offers. They apply without a code, before any coupon; only the best discount applies, plus free delivery or a gift."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setExporting(true)}>
              Usage CSV
            </Button>
            <Button onClick={() => setEditing('new')}>New offer</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search promotions" placeholder="Name or title" />
        <FilterSelect
          label="State"
          value={params.state}
          onChange={(value) => list.setFilter('state', value)}
          options={Object.entries(STATE_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          label="Type"
          value={params.type}
          onChange={(value) => list.setFilter('type', value)}
          options={Object.entries(TYPES).map(([value, { label }]) => ({ value, label }))}
        />
      </div>

      <DataTable
        caption="Promotions"
        columns={columns}
        rows={promotions.data?.data}
        isLoading={promotions.isLoading}
        error={promotions.error}
        onRetry={promotions.refetch}
        meta={promotions.data?.meta}
        onPageChange={list.setPage}
        empty={{
          title: params.search || params.state || params.type ? 'No offers match' : 'No promotions yet',
          text: 'Create an offer such as "second strap 20% off" or free delivery for a weekend.',
          action: <Button onClick={() => setEditing('new')}>New offer</Button>,
        }}
      />

      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New offer' : `Edit ${editing?.name ?? ''}`} onClose={() => setEditing(null)}>
        {editing ? (
          <PromotionForm
            promotion={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(data, created) => {
              setEditing(null)
              refresh()
              toast.show(`${data.name} ${created ? 'created' : 'saved'}`)
            }}
          />
        ) : null}
      </Modal>

      <Modal open={exporting} title="Promotion usage" onClose={() => setExporting(false)}>
        {exporting ? <UsageExport promotions={promotions.data?.data ?? []} onDone={() => setExporting(false)} /> : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Turn off ${toggling?.name}?` : `Turn on ${toggling?.name}?`}
        message={toggling?.isActive ? 'It stops applying to carts straight away.' : 'It applies to carts between its dates.'}
        confirmLabel={toggling?.isActive ? 'Turn off' : 'Turn on'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        onConfirm={async () => {
          await adminPromotionApi.setStatus(toggling._id, !toggling.isActive)
          refresh()
          toast.show(`${toggling.name} ${toggling.isActive ? 'turned off' : 'turned on'}`)
        }}
        onClose={() => setToggling(null)}
      />
    </div>
  )
}
