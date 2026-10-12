import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminBundleApi, adminCatalogApi } from '../../api/endpoints'
import { Badge, Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { inputToPaise, paiseToInput, slugify } from '../format'
import { useListParams } from '../hooks/useListParams'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const STATE_TONES = { live: 'new', scheduled: 'info', ended: 'muted', off: 'muted' }
const STATE_LABELS = { live: 'Live', scheduled: 'Scheduled', ended: 'Ended', off: 'Off' }
const MAX_STRAPS = 4

/** A date as <input type="datetime-local"> in the viewer's time zone. */
const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16)
}

const toForm = (bundle) => ({
  name: bundle?.name ?? '',
  slug: bundle?.slug ?? '',
  description: bundle?.description ?? '',
  image: bundle?.image ? [bundle.image] : [],
  products: bundle?.products ?? [],
  price: paiseToInput(bundle?.price),
  startAt: toLocalInput(bundle?.startAt),
  endAt: toLocalInput(bundle?.endAt),
  sortOrder: String(bundle?.sortOrder ?? 0),
  isActive: bundle?.isActive ?? true,
})

const separatelyOf = (products) => products.reduce((sum, product) => sum + (product.minPrice ?? 0), 0)

const validate = (values) => {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Give the set a name'
  if (!SLUG.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
  if (values.products.length < 2) errors.products = 'Pick 2 to 4 straps'
  const price = inputToPaise(values.price)
  if (!price || Number.isNaN(price)) errors.price = 'Enter the set price'
  else if (values.products.length >= 2 && price >= separatelyOf(values.products)) errors.price = 'Make it lower than buying the straps separately'
  const order = Number(values.sortOrder)
  if (!Number.isInteger(order) || order < 0 || order > 1000) errors.sortOrder = 'Enter 0 to 1000'
  if (values.startAt && values.endAt && new Date(values.endAt) <= new Date(values.startAt)) errors.endAt = 'The end must be after the start'
  return errors
}

const toPayload = (values) => ({
  name: values.name.trim(),
  slug: values.slug,
  description: values.description.trim(),
  image: values.image[0] ?? '',
  productIds: values.products.map((product) => product._id),
  price: inputToPaise(values.price),
  startAt: values.startAt ? new Date(values.startAt).toISOString() : null,
  endAt: values.endAt ? new Date(values.endAt).toISOString() : null,
  sortOrder: Number(values.sortOrder),
  isActive: values.isActive,
})

/** Finds straps by name and keeps the chosen ones in order. */
function StrapPicker({ value, onChange, error }) {
  const [search, setSearch] = useState('')
  const results = useQuery({
    queryKey: ['admin', 'bundleProducts', search],
    queryFn: () => adminCatalogApi.products({ search, limit: 6 }).then((envelope) => envelope.data),
    enabled: search.trim().length >= 2,
    placeholderData: keepPreviousData,
  })
  const chosen = new Set(value.map((product) => product._id))
  const move = (index, step) => {
    const next = [...value]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    onChange(next)
  }

  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-medium">Straps in the set</legend>
      {value.length ? (
        <ol className="space-y-2">
          {value.map((product, index) => (
            <li key={product._id} className="flex items-center gap-3 rounded-lg bg-paper px-3 py-2 text-sm">
              <span className="text-muted">{index + 1}.</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{product.name}</span>
                <span className="block text-xs text-muted">
                  {product.minPrice ? `From ${formatPrice(product.minPrice)}` : 'No sizes on sale'}
                  {product.isActive === false ? ' · hidden from the shop' : ''}
                </span>
              </span>
              <Button type="button" size="sm" variant="outline" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${product.name} up`}>
                ↑
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={index === value.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${product.name} down`}>
                ↓
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => onChange(value.filter((item) => item._id !== product._id))} aria-label={`Remove ${product.name}`}>
                ×
              </Button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">No straps yet. Find them by name below.</p>
      )}

      {value.length < MAX_STRAPS ? (
        <div>
          <TextField id="bundleProductSearch" label="Find a strap" placeholder="Heritage" value={search} onChange={(event) => setSearch(event.target.value)} />
          {search.trim().length >= 2 ? (
            <ul className="mt-2 space-y-1" aria-label="Matching straps">
              {(results.data ?? []).map((product) => (
                <li key={product._id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    {product.name} <span className="text-xs text-muted">{product.fromPrice ? formatPrice(product.fromPrice) : 'No sizes on sale'}</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={chosen.has(product._id)}
                    // The product list gives the cheapest active variant as fromPrice.
                    onClick={() => onChange([...value, { _id: product._id, name: product.name, minPrice: product.fromPrice ?? null }])}
                  >
                    {chosen.has(product._id) ? 'Added' : 'Add'} <span className="sr-only">{product.name}</span>
                  </Button>
                </li>
              ))}
              {results.data && !results.data.length ? <li className="text-sm text-muted">No straps match.</li> : null}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted">A set holds up to {MAX_STRAPS} straps.</p>
      )}
      {error ? <p className="text-sm text-sale">{error}</p> : null}
    </fieldset>
  )
}

function BundleForm({ bundle, onSaved, onCancel }) {
  const [values, setValues] = useState(() => toForm(bundle))
  const [slugTouched, setSlugTouched] = useState(Boolean(bundle))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value, ...(name === 'name' && !slugTouched ? { slug: slugify(value) } : {}) }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })
  const separately = separatelyOf(values.products)
  const price = inputToPaise(values.price)

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return setFormError('Please fix the highlighted fields.')

    setSaving(true)
    try {
      const { data } = bundle ? await adminBundleApi.update(bundle._id, toPayload(values)) : await adminBundleApi.create(toPayload(values))
      onSaved(data, !bundle)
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
        <TextField id="bundleName" label="Name" placeholder="Desk to Weekend" maxLength={80} {...text('name')} data-autofocus />
        <TextField
          id="bundleSlug"
          label="Address"
          hint={values.slug ? `/sets/${values.slug}` : 'Filled from the name'}
          maxLength={80}
          {...text('slug')}
          onChange={(event) => {
            setSlugTouched(true)
            set('slug', event.target.value.toLowerCase())
          }}
        />
      </div>
      <TextAreaField id="bundleDescription" label="Description (optional)" rows={2} maxLength={500} {...text('description')} />

      <StrapPicker value={values.products} onChange={(products) => set('products', products)} error={errors.products} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="bundlePrice"
          label="Set price (₹)"
          inputMode="decimal"
          placeholder="3999"
          hint={
            values.products.length >= 2
              ? `Separately from ${formatPrice(separately)}${price && price < separately ? `; saves ${formatPrice(separately - price)}` : ''}`
              : 'For one of each strap, in any size and colour'
          }
          {...text('price')}
        />
        <TextField id="bundleOrder" label="Order on the sets page" inputMode="numeric" hint="Lower comes first" {...text('sortOrder')} />
      </div>

      <ImageUploader label="Cover image (optional)" hint="Without one, the straps' photos are shown side by side." value={values.image} onChange={(images) => set('image', images)} max={1} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="bundleStart" label="Starts (optional)" type="datetime-local" {...text('startAt')} />
        <TextField id="bundleEnd" label="Ends (optional)" type="datetime-local" {...text('endAt')} />
      </div>

      <ToggleField id="bundleActive" label="On" description="Off sets are hidden and never priced in carts" checked={values.isActive} onChange={(checked) => set('isActive', checked)} />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {bundle ? 'Save set' : 'Create set'}
        </Button>
      </div>
    </form>
  )
}

export default function BundlesPage() {
  useDocumentTitle('Sets · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [editing, setEditing] = useState(null) // 'new' | bundle
  const [toggling, setToggling] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const params = { search: list.get('search'), state: list.get('state'), page: list.page, limit: 20 }
  const bundles = useQuery({
    queryKey: ['admin', 'bundles', params],
    queryFn: () => adminBundleApi.list(params),
    placeholderData: keepPreviousData,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'bundles'] })
    // The storefront's sets and carts change with them.
    queryClient.invalidateQueries({ queryKey: ['bundles'] })
    queryClient.invalidateQueries({ queryKey: ['cart'] })
  }

  const columns = [
    {
      key: 'set',
      header: 'Set',
      render: (bundle) => (
        <button type="button" onClick={() => setEditing(bundle)} className="text-left">
          <span className="block font-medium hover:underline">{bundle.name}</span>
          <span className="block max-w-80 text-xs text-muted">{bundle.products.map((product) => product.name).join(' + ')}</span>
        </button>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      render: (bundle) => (
        <>
          <span className="block">{formatPrice(bundle.price)}</span>
          <span className="block text-xs text-muted">
            {bundle.saving ? `Saves ${formatPrice(bundle.saving)} on ${formatPrice(bundle.separately)}` : `No saving on ${formatPrice(bundle.separately)}`}
          </span>
        </>
      ),
    },
    {
      key: 'dates',
      header: 'When',
      render: (bundle) => (
        <span className="text-xs text-muted">
          {bundle.startAt || bundle.endAt
            ? `${bundle.startAt ? formatDateTime(bundle.startAt) : 'Now'} – ${bundle.endAt ? formatDateTime(bundle.endAt) : 'no end'}`
            : 'Always'}
        </span>
      ),
    },
    {
      key: 'usage',
      header: 'Sold',
      align: 'right',
      render: (bundle) => (
        <>
          <span className="block whitespace-nowrap">
            {bundle.usage.orders} {bundle.usage.orders === 1 ? 'order' : 'orders'}
          </span>
          {bundle.usage.discount ? <span className="block text-xs text-muted">{formatPrice(bundle.usage.discount)} off</span> : null}
        </>
      ),
    },
    {
      key: 'state',
      header: 'State',
      render: (bundle) => (
        <>
          <Badge tone={STATE_TONES[bundle.state]}>{STATE_LABELS[bundle.state]}</Badge>
          {bundle.products.some((product) => !product.isActive) ? <span className="mt-1 block text-xs text-sale">A strap is hidden</span> : null}
        </>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (bundle) => (
        <div className="flex justify-end gap-2 whitespace-nowrap">
          <Button size="sm" variant="outline" onClick={() => setEditing(bundle)}>
            Edit <span className="sr-only">{bundle.name}</span>
          </Button>
          <Button size="sm" variant="outline" className="min-w-[5.5rem]" onClick={() => setToggling(bundle)}>
            {bundle.isActive ? 'Turn off' : 'Turn on'} <span className="sr-only">{bundle.name}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDeleting(bundle)}>
            Delete <span className="sr-only">{bundle.name}</span>
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Sets"
        description="A few straps sold together for one price, in any size and colour. The cart applies the set price automatically; like promotions, only the best discount applies."
        actions={<Button onClick={() => setEditing('new')}>New set</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search sets" placeholder="Name" />
        <FilterSelect
          label="State"
          value={params.state}
          onChange={(value) => list.setFilter('state', value)}
          options={Object.entries(STATE_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </div>

      <DataTable
        caption="Sets"
        columns={columns}
        rows={bundles.data?.data}
        isLoading={bundles.isLoading}
        error={bundles.error}
        onRetry={bundles.refetch}
        meta={bundles.data?.meta}
        onPageChange={list.setPage}
        empty={{
          title: params.search || params.state ? 'No sets match' : 'No sets yet',
          text: 'Put two to four straps together for one price, such as a leather and a sailcloth strap.',
          action: <Button onClick={() => setEditing('new')}>New set</Button>,
        }}
      />

      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New set' : `Edit ${editing?.name ?? ''}`} onClose={() => setEditing(null)}>
        {editing ? (
          <BundleForm
            bundle={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(data, created) => {
              setEditing(null)
              refresh()
              toast.show(`${data.name} ${created ? 'created' : 'saved'}`)
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Turn off ${toggling?.name}?` : `Turn on ${toggling?.name}?`}
        message={toggling?.isActive ? 'It leaves the shop and stops applying to carts straight away.' : 'It shows in the shop and applies to carts between its dates.'}
        confirmLabel={toggling?.isActive ? 'Turn off' : 'Turn on'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        onConfirm={async () => {
          await adminBundleApi.setStatus(toggling._id, !toggling.isActive)
          refresh()
          toast.show(`${toggling.name} ${toggling.isActive ? 'turned off' : 'turned on'}`)
        }}
        onClose={() => setToggling(null)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name}?`}
        message="Past orders keep the set's name and saving. To pause a set instead, turn it off."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          await adminBundleApi.remove(deleting._id)
          refresh()
          toast.show(`${deleting.name} deleted`)
        }}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
