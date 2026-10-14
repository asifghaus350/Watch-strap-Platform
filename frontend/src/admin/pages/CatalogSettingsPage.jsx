import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { adminCatalogApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import DataTable from '../components/DataTable'
import { SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader, { StatusPill } from '../components/PageHeader'
import { slugify } from '../format'
import { useCatalogList, useRefreshCatalog } from '../hooks/useCatalogLists'
import { thumbnail } from '../../utils/images'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/

const CATEGORY_TYPES = [
  { value: 'strapType', label: 'Strap type (Leather, Rubber…)' },
  { value: 'device', label: 'Device (Apple Watch straps…)' },
]

/**
 * What each reference list stores. `fields` decides the form; `extra` adds
 * a column to the table.
 */
const RESOURCES = {
  categories: {
    title: 'Categories',
    singular: 'category',
    fields: ['name', 'slug', 'type', 'description', 'image', 'sortOrder'],
    extra: { header: 'Type', render: (row) => (row.type === 'strapType' ? 'Strap type' : 'Device') },
    note: 'Every product needs a strap-type category. Device categories group smartwatch straps in the menu.',
  },
  collections: {
    title: 'Collections',
    singular: 'collection',
    fields: ['name', 'slug', 'featured', 'description', 'image', 'sortOrder'],
    extra: { header: 'Featured', render: (row) => (row.featured ? 'Yes' : '—') },
    note: 'Curated groups of products, such as Heritage or Outdoor.',
  },
  materials: {
    title: 'Materials',
    singular: 'material',
    fields: ['name', 'slug', 'description', 'image', 'sortOrder'],
    note: 'Used to describe variants and as a shop filter.',
  },
  colors: {
    title: 'Colours',
    singular: 'colour',
    fields: ['name', 'slug', 'hexCode', 'description', 'image', 'sortOrder'],
    extra: { header: 'Swatch', render: (row) => (row.hexCode ? <code className="text-xs">{row.hexCode.toUpperCase()}</code> : '—') },
    note: 'The hex code draws the colour swatch on product pages.',
  },
  'lug-widths': {
    title: 'Lug widths',
    singular: 'lug width',
    fields: ['value', 'label', 'image'],
    note: 'Find My Strap matches traditional watches to straps by lug width.',
  },
}

// `record` is null when adding (a default parameter would not cover null).
const toForm = (record) => ({
  name: record?.name ?? '',
  slug: record?.slug ?? '',
  type: record?.type ?? 'strapType',
  featured: record?.featured ?? false,
  hexCode: record?.hexCode ?? '',
  description: record?.description ?? '',
  images: record?.image ? [record.image] : [],
  sortOrder: record?.sortOrder ?? 0,
  value: record?.value ?? '',
  label: record?.label ?? '',
})

const validate = (fields, values) => {
  const errors = {}
  if (fields.includes('name') && !values.name.trim()) errors.name = 'Enter a name'
  if (fields.includes('slug') && !SLUG.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
  if (fields.includes('hexCode') && values.hexCode && !HEX.test(values.hexCode)) errors.hexCode = 'Use a hex colour such as #6B4226'
  if (fields.includes('sortOrder') && !(Number.isInteger(Number(values.sortOrder)) && Number(values.sortOrder) >= 0)) {
    errors.sortOrder = 'Use a whole number, 0 or more'
  }
  if (fields.includes('value') && !(Number(values.value) > 0)) errors.value = 'Enter the width in mm, e.g. 20'
  if (fields.includes('label') && !values.label.trim()) errors.label = 'Enter a label, e.g. 20mm'
  return errors
}

/** Only the fields this list has, in the shape the API expects. */
const toPayload = (fields, values) => {
  const payload = {}
  for (const field of fields) {
    if (field === 'image') payload.image = values.images[0] ?? null
    else if (field === 'sortOrder') payload.sortOrder = Number(values.sortOrder)
    else if (field === 'value') payload.value = Number(values.value)
    else if (field === 'hexCode') payload.hexCode = values.hexCode.trim() || null
    else if (typeof values[field] === 'string') payload[field] = values[field].trim()
    else payload[field] = values[field]
  }
  return payload
}

function RecordForm({ resource, record, onSaved, onCancel }) {
  const config = RESOURCES[resource]
  const { fields } = config
  const [values, setValues] = useState(() => toForm(record))
  // New records follow the name until the slug (or label) is edited by hand.
  const [followName, setFollowName] = useState(!record)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    const next = { ...values, [name]: value }
    if (followName && name === 'name') next.slug = slugify(value)
    if (followName && name === 'value') next.label = value ? `${value}mm` : ''
    if (name === 'slug' || name === 'label') setFollowName(false)
    setValues(next)
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }

  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(fields, values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const payload = toPayload(fields, values)
      const { data } = record
        ? await adminCatalogApi.update(resource, record._id, payload)
        : await adminCatalogApi.create(resource, payload)
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form id="record-form" onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      {fields.includes('value') ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="value" label="Width (mm)" inputMode="decimal" {...text('value')} data-autofocus />
          <TextField id="label" label="Label" hint="Shown to customers, e.g. 20mm" {...text('label')} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="name" label="Name" {...text('name')} data-autofocus />
          <TextField id="slug" label="Slug" hint="Used in shop links, e.g. /shop?material=suede" {...text('slug')} />
        </div>
      )}

      {fields.includes('type') ? (
        <SelectField id="type" label="Type" options={CATEGORY_TYPES} value={values.type} onChange={(event) => set('type', event.target.value)} />
      ) : null}

      {fields.includes('hexCode') ? (
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <TextField id="hexCode" label="Hex code" placeholder="#6B4226" {...text('hexCode')} />
          </div>
          <input
            type="color"
            aria-label="Pick a colour"
            value={HEX.test(values.hexCode) && values.hexCode.length === 7 ? values.hexCode : '#000000'}
            onChange={(event) => set('hexCode', event.target.value)}
            className="mb-[1px] h-12 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1"
          />
        </div>
      ) : null}

      {fields.includes('featured') ? (
        <ToggleField
          id="featured"
          label="Featured"
          description="Shown on the home page"
          checked={values.featured}
          onChange={(checked) => set('featured', checked)}
        />
      ) : null}

      {fields.includes('description') ? <TextAreaField id="description" label="Description (optional)" rows={3} {...text('description')} /> : null}

      {fields.includes('image') ? (
        <ImageUploader label="Image (optional)" value={values.images} onChange={(images) => set('images', images)} max={1} />
      ) : null}

      {fields.includes('sortOrder') ? (
        <div className="max-w-40">
          <TextField id="sortOrder" label="Sort order" inputMode="numeric" hint="Lower numbers come first" {...text('sortOrder')} />
        </div>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {record ? 'Save changes' : `Add ${config.singular}`}
        </Button>
      </div>
    </form>
  )
}

function ResourcePanel({ resource }) {
  const config = RESOURCES[resource]
  const list = useCatalogList(resource)
  const refresh = useRefreshCatalog()
  const toast = useToast()
  const [editing, setEditing] = useState(null) // 'new' | record
  const [toggling, setToggling] = useState(null)

  const columns = [
    {
      key: 'name',
      header: 'Name',
      render: (row) => (
        <span className="flex items-center gap-3">
          {resource === 'colors' ? (
            <span className="size-6 shrink-0 rounded-full border border-line" style={{ background: row.hexCode || 'transparent' }} aria-hidden="true" />
          ) : row.image ? (
            <img src={thumbnail(row.image)} alt="" className="size-8 shrink-0 rounded-md object-cover" />
          ) : null}
          <span className="font-medium">{row.name ?? row.label}</span>
        </span>
      ),
    },
    resource === 'lug-widths'
      ? { key: 'value', header: 'Width', render: (row) => `${row.value} mm` }
      : { key: 'slug', header: 'Slug', render: (row) => <code className="text-xs text-ink-soft">{row.slug}</code> },
    ...(config.extra ? [{ key: 'extra', ...config.extra }] : []),
    ...(resource === 'lug-widths' ? [] : [{ key: 'sortOrder', header: 'Order', align: 'right' }]),
    { key: 'isActive', header: 'Status', render: (row) => <StatusPill active={row.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <span className="flex justify-end gap-3 whitespace-nowrap text-sm">
          <button type="button" onClick={() => setEditing(row)} className="font-medium underline-offset-2 hover:underline">
            Edit <span className="sr-only">{row.name ?? row.label}</span>
          </button>
          <button
            type="button"
            onClick={() => setToggling(row)}
            className={`underline-offset-2 hover:underline ${row.isActive ? 'text-sale' : 'text-forest'}`}
          >
            {row.isActive ? 'Deactivate' : 'Activate'} <span className="sr-only">{row.name ?? row.label}</span>
          </button>
        </span>
      ),
    },
  ]

  const saved = (record) => {
    refresh(resource)
    toast.show(editing === 'new' ? `${record.name ?? record.label} added` : `${record.name ?? record.label} saved`)
    setEditing(null)
  }

  const toggle = async () => {
    await adminCatalogApi.setStatus(resource, toggling._id, !toggling.isActive)
    refresh(resource)
    toast.show(`${toggling.name ?? toggling.label} ${toggling.isActive ? 'deactivated' : 'activated'}`)
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">{config.note}</p>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Icon name="plus" className="size-4" />
          Add {config.singular}
        </Button>
      </div>

      <DataTable
        caption={config.title}
        columns={columns}
        rows={list.data}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={list.refetch}
        empty={{ title: `No ${config.title.toLowerCase()} yet` }}
      />

      <Modal
        open={Boolean(editing)}
        title={editing === 'new' ? `Add ${config.singular}` : `Edit ${editing?.name ?? editing?.label ?? ''}`}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <RecordForm
            key={editing === 'new' ? 'new' : editing._id}
            resource={resource}
            record={editing === 'new' ? null : editing}
            onSaved={saved}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Deactivate ${toggling?.name ?? toggling?.label}?` : `Activate ${toggling?.name ?? toggling?.label}?`}
        message={
          toggling?.isActive
            ? 'It disappears from the store’s menus and filters. Products that use it keep it, and you can activate it again at any time.'
            : 'It appears in the store’s menus and filters again.'
        }
        confirmLabel={toggling?.isActive ? 'Deactivate' : 'Activate'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(null)}
      />
    </div>
  )
}

export default function CatalogSettingsPage() {
  useDocumentTitle('Catalog settings · Admin')
  const [params, setParams] = useSearchParams()
  const active = RESOURCES[params.get('tab')] ? params.get('tab') : 'categories'

  return (
    <div>
      <PageHeader title="Catalog settings" description="The lists products are organised and filtered by." />

      <div role="tablist" aria-label="Catalog lists" className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {Object.entries(RESOURCES).map(([key, config]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active === key}
            onClick={() => setParams(key === 'categories' ? {} : { tab: key }, { replace: true })}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
              active === key ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {config.title}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={RESOURCES[active].title}>
        <ResourcePanel key={active} resource={active} />
      </div>
    </div>
  )
}
