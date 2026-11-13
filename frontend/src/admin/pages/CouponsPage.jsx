import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminCouponApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput, SelectField, TextField, ToggleField } from '../components/fields'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { inputToPaise, paiseToInput } from '../format'
import { useListParams } from '../hooks/useListParams'
import { APPLIES_TO } from '../../utils/watches'

const CODE = /^[A-Z0-9_-]{3,30}$/

/** "10% off, up to ₹300" or "₹200 off" */
const discountText = (coupon) =>
  coupon.discountType === 'percentage'
    ? `${coupon.discountValue}% off${coupon.maximumDiscount ? `, up to ${formatPrice(coupon.maximumDiscount)}` : ''}`
    : `${formatPrice(coupon.discountValue)} off`

/** Where the coupon is in its life right now. */
const stateOf = (coupon, now = Date.now()) => {
  if (!coupon.isActive) return { label: 'Off', tone: 'muted' }
  if (coupon.endAt && new Date(coupon.endAt) < now) return { label: 'Expired', tone: 'muted' }
  if (coupon.startAt && new Date(coupon.startAt) > now) return { label: 'Scheduled', tone: 'info' }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return { label: 'Used up', tone: 'muted' }
  return { label: 'Running', tone: 'new' }
}

/** A Date as the value of <input type="datetime-local"> in the viewer's time zone. */
const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60 * 1000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const toForm = (coupon) => ({
  code: coupon?.code ?? '',
  description: coupon?.description ?? '',
  discountType: coupon?.discountType ?? 'percentage',
  appliesTo: coupon?.appliesTo ?? 'straps',
  discountValue:
    coupon?.discountType === 'fixed' ? paiseToInput(coupon.discountValue) : coupon ? String(coupon.discountValue) : '',
  maximumDiscount: paiseToInput(coupon?.maximumDiscount),
  minimumOrderValue: coupon?.minimumOrderValue ? paiseToInput(coupon.minimumOrderValue) : '',
  usageLimit: coupon?.usageLimit ? String(coupon.usageLimit) : '',
  perUserLimit: coupon?.perUserLimit ? String(coupon.perUserLimit) : '',
  startAt: toLocalInput(coupon?.startAt),
  endAt: toLocalInput(coupon?.endAt),
  isActive: coupon?.isActive ?? true,
  showOnSite: coupon?.showOnSite ?? false,
})

const optionalCount = (text) => (String(text).trim() === '' ? null : Number(text))

const validate = (values) => {
  const errors = {}
  if (!CODE.test(values.code)) errors.code = '3–30 capital letters, numbers, hyphens or underscores'

  if (values.discountType === 'percentage') {
    const percent = Number(values.discountValue)
    if (!(Number.isInteger(percent) && percent >= 1 && percent <= 100)) errors.discountValue = 'A whole percent from 1 to 100'
  } else {
    const amount = inputToPaise(values.discountValue)
    if (!amount || Number.isNaN(amount) || amount < 100) errors.discountValue = 'Enter an amount in rupees, at least ₹1'
  }

  for (const name of ['maximumDiscount', 'minimumOrderValue']) {
    if (Number.isNaN(inputToPaise(values[name]))) errors[name] = 'Enter an amount in rupees, or leave it empty'
  }
  for (const name of ['usageLimit', 'perUserLimit']) {
    const text = String(values[name]).trim()
    if (text && !(/^\d+$/.test(text) && Number(text) >= 1)) errors[name] = 'A whole number of at least 1, or leave it empty'
  }
  if (values.startAt && values.endAt && new Date(values.endAt) <= new Date(values.startAt)) {
    errors.endAt = 'The end must be after the start'
  }
  return errors
}

const toPayload = (values) => ({
  code: values.code,
  description: values.description.trim(),
  discountType: values.discountType,
  appliesTo: values.appliesTo,
  discountValue: values.discountType === 'percentage' ? Number(values.discountValue) : inputToPaise(values.discountValue),
  maximumDiscount: values.discountType === 'percentage' ? inputToPaise(values.maximumDiscount) : null,
  minimumOrderValue: inputToPaise(values.minimumOrderValue) ?? 0,
  usageLimit: optionalCount(values.usageLimit),
  perUserLimit: optionalCount(values.perUserLimit),
  startAt: values.startAt ? new Date(values.startAt).toISOString() : null,
  endAt: values.endAt ? new Date(values.endAt).toISOString() : null,
  isActive: values.isActive,
  showOnSite: values.showOnSite,
})

function CouponForm({ coupon, onSaved, onCancel }) {
  const [values, setValues] = useState(() => toForm(coupon))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues({ ...values, [name]: name === 'code' ? value.toUpperCase() : value })
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const { data } = coupon ? await adminCouponApi.update(coupon._id, toPayload(values)) : await adminCouponApi.create(toPayload(values))
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      setSaving(false)
    }
  }

  const percent = values.discountType === 'percentage'

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="code" label="Code" placeholder="DIWALI25" hint="What customers type at checkout" {...text('code')} data-autofocus />
        <TextField id="description" label="Description (optional)" placeholder="Shown when the code is applied" {...text('description')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="discountType"
          label="Discount"
          options={[
            { value: 'percentage', label: 'Percentage off' },
            { value: 'fixed', label: 'Fixed amount off (₹)' },
          ]}
          value={values.discountType}
          onChange={(event) => set('discountType', event.target.value)}
        />
        <TextField id="discountValue" label={percent ? 'Percent off' : 'Amount off (₹)'} inputMode="decimal" placeholder={percent ? '10' : '200'} {...text('discountValue')} />
        {percent ? (
          <TextField id="maximumDiscount" label="Most it can take off (₹, optional)" inputMode="decimal" placeholder="300" {...text('maximumDiscount')} />
        ) : null}
        <TextField id="minimumOrderValue" label="Minimum order (₹, optional)" inputMode="decimal" placeholder="1499" {...text('minimumOrderValue')} />
        <SelectField
          id="appliesTo"
          label="Works on"
          hint="Its discount and minimum count only these products"
          options={APPLIES_TO}
          value={values.appliesTo}
          onChange={(event) => set('appliesTo', event.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="usageLimit" label="Total uses (optional)" inputMode="numeric" hint="Empty = unlimited" {...text('usageLimit')} />
        <TextField id="perUserLimit" label="Uses per customer (optional)" inputMode="numeric" hint="1 = once per customer" {...text('perUserLimit')} />
        <TextField id="startAt" label="Starts (optional)" type="datetime-local" {...text('startAt')} />
        <TextField id="endAt" label="Ends (optional)" type="datetime-local" {...text('endAt')} />
      </div>

      <ToggleField id="couponActive" label="Active" description="Inactive codes are refused at checkout" checked={values.isActive} onChange={(checked) => set('isActive', checked)} />
      <ToggleField
        id="couponShowOnSite"
        label="Show on the site"
        description="Listed under Offers available on product pages (straps or watches, as chosen above) and at checkout, where shoppers apply it with one click. Leave off for a private code you hand out yourself."
        checked={values.showOnSite}
        onChange={(checked) => set('showOnSite', checked)}
      />

      {coupon ? <p className="text-xs text-muted">Used {coupon.usedCount} time{coupon.usedCount === 1 ? '' : 's'} so far.</p> : null}

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {coupon ? 'Save coupon' : 'Create coupon'}
        </Button>
      </div>
    </form>
  )
}

export default function CouponsPage() {
  useDocumentTitle('Coupons · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [editing, setEditing] = useState(null) // 'new' | coupon
  const [toggling, setToggling] = useState(null)

  const params = { search: list.get('search'), isActive: list.get('status') || undefined, page: list.page, limit: 20 }
  const coupons = useQuery({
    queryKey: ['admin', 'coupons', params],
    queryFn: () => adminCouponApi.list(params),
    placeholderData: keepPreviousData,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] })

  const columns = [
    {
      key: 'code',
      header: 'Code',
      render: (coupon) => (
        <>
          <span className="block font-mono font-medium">{coupon.code}</span>
          {coupon.description ? <span className="block max-w-56 truncate text-xs text-muted">{coupon.description}</span> : null}
        </>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      render: (coupon) => (
        <>
          <span className="block">{discountText(coupon)}</span>
          {coupon.minimumOrderValue ? <span className="block text-xs text-muted">on orders from {formatPrice(coupon.minimumOrderValue)}</span> : null}
        </>
      ),
    },
    {
      key: 'usage',
      header: 'Used',
      render: (coupon) => (
        <>
          <span className="block">
            {coupon.usedCount}
            {coupon.usageLimit !== null ? ` of ${coupon.usageLimit}` : ''}
          </span>
          {coupon.perUserLimit ? <span className="block text-xs text-muted">{coupon.perUserLimit} per customer</span> : null}
        </>
      ),
    },
    {
      key: 'dates',
      header: 'Valid',
      render: (coupon) =>
        coupon.startAt || coupon.endAt ? (
          <span className="text-xs">
            {coupon.startAt ? formatDateTime(coupon.startAt) : 'Now'} – {coupon.endAt ? formatDateTime(coupon.endAt) : 'no end'}
          </span>
        ) : (
          <span className="text-muted">Always</span>
        ),
    },
    {
      key: 'state',
      header: 'Status',
      render: (coupon) => {
        const state = stateOf(coupon)
        return <Badge tone={state.tone}>{state.label}</Badge>
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (coupon) => (
        <span className="flex justify-end gap-3 whitespace-nowrap text-sm">
          <button type="button" onClick={() => setEditing(coupon)} className="font-medium underline-offset-2 hover:underline">
            Edit <span className="sr-only">{coupon.code}</span>
          </button>
          <button
            type="button"
            onClick={() => setToggling(coupon)}
            className={`underline-offset-2 hover:underline ${coupon.isActive ? 'text-sale' : 'text-forest'}`}
          >
            {coupon.isActive ? 'Turn off' : 'Turn on'} <span className="sr-only">{coupon.code}</span>
          </button>
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Coupons"
        description="Discount codes customers enter at checkout. One code per order."
        actions={
          <Button size="sm" onClick={() => setEditing('new')}>
            <Icon name="plus" className="size-4" />
            New coupon
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search coupons" placeholder="Code" />
        <FilterSelect
          label="Status"
          value={list.get('status')}
          onChange={(value) => list.setFilter('status', value)}
          options={[
            { value: 'true', label: 'On' },
            { value: 'false', label: 'Off' },
          ]}
        />
      </div>

      <DataTable
        caption="Coupons"
        columns={columns}
        rows={coupons.data?.data}
        isLoading={coupons.isLoading}
        error={coupons.error}
        onRetry={coupons.refetch}
        meta={coupons.data?.meta}
        onPageChange={list.setPage}
        empty={{ title: 'No coupons yet', action: <Button onClick={() => setEditing('new')}>New coupon</Button> }}
      />

      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New coupon' : `Edit ${editing?.code ?? ''}`} onClose={() => setEditing(null)}>
        {editing ? (
          <CouponForm
            key={editing === 'new' ? 'new' : editing._id}
            coupon={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(coupon) => {
              refresh()
              toast.show(`${coupon.code} ${editing === 'new' ? 'created' : 'saved'}`)
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Turn off ${toggling?.code}?` : `Turn on ${toggling?.code}?`}
        message={
          toggling?.isActive
            ? 'Customers who try it at checkout are told it is not valid. Orders that already used it are not affected.'
            : 'Customers can use it again, within its dates and limits.'
        }
        confirmLabel={toggling?.isActive ? 'Turn off' : 'Turn on'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        onConfirm={async () => {
          await adminCouponApi.setStatus(toggling._id, !toggling.isActive)
          refresh()
          toast.show(`${toggling.code} turned ${toggling.isActive ? 'off' : 'on'}`)
        }}
        onClose={() => setToggling(null)}
      />
    </div>
  )
}
