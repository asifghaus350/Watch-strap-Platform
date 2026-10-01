import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'

import { adminWatchApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { SelectField, TextField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader, { StatusPill } from '../components/PageHeader'
import { slugify } from '../format'
import { useCatalogList } from '../hooks/useCatalogLists'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * The four levels of the watch hierarchy. `api` is the URL segment used for
 * updates and status changes; `store` is the storefront's cache key.
 */
const LEVELS = {
  brand: { title: 'Brands', singular: 'brand', api: 'watch-brands', store: 'watchBrands' },
  series: { title: 'Series', singular: 'series', api: 'watch-series', store: 'watchSeries' },
  model: { title: 'Models', singular: 'model', api: 'watch-models', store: 'watchModels' },
  size: { title: 'Sizes', singular: 'size', api: 'watch-sizes', store: 'watchSizes' },
}

const MODES = [
  { value: 'lugWidth', label: 'By lug width (traditional watches)' },
  { value: 'explicit', label: 'By mapped straps (brand connectors)' },
]
const MODE_FOR_TYPE = { smart: 'explicit', traditional: 'lugWidth' }

const keyFor = (level, parentId) => ['admin', 'watches', level, parentId ?? 'all']

const idOf = (value) => (value && typeof value === 'object' ? value._id : value ?? '')

function useLevel(level, parentId, fetcher) {
  return useQuery({
    queryKey: keyFor(level, parentId),
    queryFn: () => fetcher(parentId).then((envelope) => envelope.data),
    enabled: level === 'brand' || Boolean(parentId),
  })
}

const toForm = (level, record) => ({
  name: record?.name ?? '',
  slug: record?.slug ?? '',
  type: record?.type ?? 'traditional',
  compatibilityMode: record?.compatibilityMode ?? 'lugWidth',
  images: (level === 'brand' ? record?.logo : record?.image) ? [level === 'brand' ? record.logo : record.image] : [],
  label: record?.label ?? '',
  dimensions: record?.dimensions ?? '',
  lugWidthId: idOf(record?.lugWidthId),
})

const validate = (level, values) => {
  const errors = {}
  if (level === 'size') {
    if (!values.label.trim()) errors.label = 'Enter the size, e.g. 45mm'
    return errors
  }
  if (!values.name.trim()) errors.name = 'Enter a name'
  if (!SLUG.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
  return errors
}

const toPayload = (level, values) => {
  if (level === 'size') {
    return { label: values.label.trim(), dimensions: values.dimensions.trim() || null, lugWidthId: values.lugWidthId || null }
  }
  const payload = { name: values.name.trim(), slug: values.slug }
  if (level === 'brand') Object.assign(payload, { type: values.type, compatibilityMode: values.compatibilityMode, logo: values.images[0] ?? null })
  if (level === 'model') payload.image = values.images[0] ?? null
  return payload
}

function RecordForm({ level, record, parent, brand, onSaved, onCancel }) {
  const lugWidths = useCatalogList('lug-widths')
  const [values, setValues] = useState(() => toForm(level, record))
  const [followName, setFollowName] = useState(!record)
  const [followType, setFollowType] = useState(!record)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    const next = { ...values, [name]: value }
    if (name === 'name' && followName) next.slug = slugify(value)
    if (name === 'slug') setFollowName(false)
    if (name === 'type' && followType) next.compatibilityMode = MODE_FOR_TYPE[value]
    if (name === 'compatibilityMode') setFollowType(false)
    setValues(next)
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(level, values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const payload = toPayload(level, values)
      const create = {
        brand: () => adminWatchApi.createBrand(payload),
        series: () => adminWatchApi.createSeries(parent._id, payload),
        model: () => adminWatchApi.createModel(parent._id, payload),
        size: () => adminWatchApi.createSize(parent._id, payload),
      }[level]
      const { data } = record ? await adminWatchApi.update(LEVELS[level].api, record._id, payload) : await create()
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      setSaving(false)
    }
  }

  const needsLugWidth = level === 'size' && brand?.compatibilityMode === 'lugWidth'

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      {parent ? (
        <p className="text-sm text-muted">
          In <strong className="text-ink">{parent.name}</strong>
        </p>
      ) : null}

      {level === 'size' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="label" label="Size" placeholder="45mm" {...text('label')} data-autofocus />
            <TextField id="dimensions" label="Case dimensions (optional)" placeholder="45 x 38 x 10.7 mm" {...text('dimensions')} />
          </div>
          <SelectField
            id="lugWidthId"
            label={needsLugWidth ? 'Lug width' : 'Lug width (optional)'}
            placeholder="Not set"
            options={(lugWidths.data || [])
              .filter((width) => width.isActive || width._id === values.lugWidthId)
              .map((width) => ({ value: width._id, label: width.label }))}
            value={values.lugWidthId}
            onChange={(event) => set('lugWidthId', event.target.value)}
            hint={
              needsLugWidth
                ? `${brand.name} is matched by lug width: without it, Find My Strap cannot suggest straps for this size.`
                : 'Only used when the brand is matched by lug width.'
            }
          />
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="name" label="Name" {...text('name')} data-autofocus />
          <TextField id="slug" label="Slug" hint="Used in Find My Strap links" {...text('slug')} />
        </div>
      )}

      {level === 'brand' ? (
        <>
          <SelectField
            id="type"
            label="Type"
            options={[
              { value: 'traditional', label: 'Traditional watch' },
              { value: 'smart', label: 'Smartwatch' },
            ]}
            value={values.type}
            onChange={(event) => set('type', event.target.value)}
          />
          <SelectField
            id="compatibilityMode"
            label="How straps are matched"
            options={MODES}
            value={values.compatibilityMode}
            onChange={(event) => set('compatibilityMode', event.target.value)}
            hint="By lug width: any standard strap of the watch's lug width fits. By mapped straps: only straps linked on the Compatibility screen fit."
          />
        </>
      ) : null}

      {level === 'brand' || level === 'model' ? (
        <ImageUploader
          label={level === 'brand' ? 'Logo (optional)' : 'Image (optional)'}
          value={values.images}
          onChange={(images) => set('images', images)}
          max={1}
        />
      ) : null}

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {record ? 'Save changes' : `Add ${LEVELS[level].singular}`}
        </Button>
      </div>
    </form>
  )
}

function Column({ level, query, selectedId, onSelect, onAdd, onEdit, onToggle, disabledText, meta, warn }) {
  const config = LEVELS[level]

  return (
    <section aria-label={config.title} className="flex min-w-0 flex-col rounded-card border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="font-sans text-sm font-semibold">
          {config.title}
          {query.data ? <span className="ml-1.5 font-normal text-muted">{query.data.length}</span> : null}
        </h2>
        <button
          type="button"
          onClick={onAdd}
          disabled={Boolean(disabledText)}
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-medium hover:bg-sand disabled:opacity-40"
        >
          <Icon name="plus" className="size-4" />
          Add <span className="sr-only">{config.singular}</span>
        </button>
      </div>

      <div className="max-h-[28rem] min-h-40 flex-1 overflow-y-auto p-2 lg:max-h-[60vh]">
        {disabledText ? (
          <p className="px-2 py-6 text-center text-sm text-muted">{disabledText}</p>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : query.isLoading ? (
          <div className="space-y-2 p-1">
            {[1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-10 w-full" />
            ))}
          </div>
        ) : query.data.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted">No {config.title.toLowerCase()} yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {query.data.map((record) => {
              const selected = record._id === selectedId
              const name = record.name ?? record.label
              return (
                <li key={record._id} className={`group rounded-lg ${selected ? 'bg-ink text-paper' : 'hover:bg-paper'}`}>
                  <div className="flex items-center gap-2 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={onSelect ? () => onSelect(record) : undefined}
                      aria-pressed={onSelect ? selected : undefined}
                      title={name}
                      className={`min-w-0 flex-1 text-left text-sm ${onSelect ? '' : 'cursor-default'}`}
                    >
                      <span className={`block truncate font-medium ${record.isActive ? '' : 'line-through opacity-60'}`}>{name}</span>
                      {meta ? <span className={`block truncate text-xs ${selected ? 'text-paper/70' : 'text-muted'}`}>{meta(record)}</span> : null}
                      {warn?.(record) ? (
                        <span className={`mt-0.5 flex items-center gap-1 text-xs ${selected ? 'text-paper' : 'text-sale'}`}>
                          <Icon name="alert" className="size-3.5" />
                          {warn(record)}
                        </span>
                      ) : null}
                    </button>
                    {record.isActive ? null : <StatusPill active={false} />}
                    <button
                      type="button"
                      onClick={() => onEdit(record)}
                      className={`rounded p-1 ${selected ? 'hover:bg-white/15' : 'text-muted hover:bg-sand hover:text-ink'}`}
                      aria-label={`Edit ${name}`}
                    >
                      <Icon name="edit" className="size-4" />
                    </button>
                    {/* A small switch: it shows the state and changes it (after a confirm). */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={record.isActive}
                      onClick={() => onToggle(record)}
                      title={record.isActive ? 'Active: click to deactivate' : 'Inactive: click to activate'}
                      aria-label={`${record.isActive ? 'Deactivate' : 'Activate'} ${name}`}
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition ${
                        record.isActive ? (selected ? 'bg-paper/80' : 'bg-forest') : selected ? 'bg-white/25' : 'bg-line'
                      }`}
                    >
                      <span
                        className={`inline-block size-3 rounded-full shadow transition ${selected && record.isActive ? 'bg-ink' : 'bg-white'} ${
                          record.isActive ? 'translate-x-3.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                    {onSelect ? <Icon name="chevronRight" className="size-4 shrink-0 opacity-50" /> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

export default function WatchesPage() {
  useDocumentTitle('Watch models · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(null) // { level, record?, parent? }
  const [toggling, setToggling] = useState(null) // { level, record }

  const brands = useLevel('brand', null, () => adminWatchApi.brands())
  const brandId = params.get('brand')
  const series = useLevel('series', brandId, adminWatchApi.series)
  const seriesId = params.get('series')
  const models = useLevel('model', seriesId, adminWatchApi.models)
  const modelId = params.get('model')
  const sizes = useLevel('size', modelId, adminWatchApi.sizes)

  const brand = brands.data?.find((record) => record._id === brandId)
  const currentSeries = series.data?.find((record) => record._id === seriesId)
  const model = models.data?.find((record) => record._id === modelId)

  // Choosing a level clears the levels below it.
  const choose = (changes) => setParams(Object.fromEntries(Object.entries(changes).filter(([, value]) => value)), { replace: true })

  const refresh = (level) => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'watches', level] })
    queryClient.invalidateQueries({ queryKey: [LEVELS[level].store] })
  }

  const parentFor = { brand: null, series: brand, model: currentSeries, size: model }

  const saved = (record) => {
    refresh(editing.level)
    toast.show(`${record.name ?? record.label} ${editing.record ? 'saved' : 'added'}`)
    setEditing(null)
  }

  const toggle = async () => {
    const { level, record } = toggling
    await adminWatchApi.setStatus(LEVELS[level].api, record._id, !record.isActive)
    refresh(level)
    toast.show(`${record.name ?? record.label} ${record.isActive ? 'deactivated' : 'activated'}`)
  }

  const handlers = (level) => ({
    onAdd: () => setEditing({ level, parent: parentFor[level] }),
    onEdit: (record) => setEditing({ level, record, parent: parentFor[level] }),
    onToggle: (record) => setToggling({ level, record }),
  })

  if (brands.isError) {
    return (
      <div>
        <PageHeader title="Watch models" />
        <ErrorState error={brands.error} onRetry={brands.refetch} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Watch models"
        description="The watches customers pick in Find My Strap: brand, then series, model and case size."
      />

      {brand ? (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{brand.name}</span>
          <Badge tone={brand.compatibilityMode === 'explicit' ? 'info' : 'muted'}>
            {brand.compatibilityMode === 'explicit' ? 'Matched by mapped straps' : 'Matched by lug width'}
          </Badge>
          <span className="text-muted">
            {brand.compatibilityMode === 'explicit'
              ? 'Link straps to these watches on the Compatibility screen.'
              : 'Give every size a lug width so straps can be matched.'}
          </span>
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Column
          level="brand"
          query={brands}
          selectedId={brandId}
          onSelect={(record) => choose({ brand: record._id })}
          meta={(record) => `${record.type === 'smart' ? 'Smartwatch' : 'Traditional'} · ${record.compatibilityMode === 'explicit' ? 'mapped straps' : 'by lug width'}`}
          {...handlers('brand')}
        />
        <Column
          level="series"
          query={series}
          selectedId={seriesId}
          onSelect={(record) => choose({ brand: brandId, series: record._id })}
          disabledText={brandId ? null : 'Choose a brand to see its series.'}
          {...handlers('series')}
        />
        <Column
          level="model"
          query={models}
          selectedId={modelId}
          onSelect={(record) => choose({ brand: brandId, series: seriesId, model: record._id })}
          disabledText={seriesId ? null : 'Choose a series to see its models.'}
          {...handlers('model')}
        />
        <Column
          level="size"
          query={sizes}
          disabledText={modelId ? null : 'Choose a model to see its sizes.'}
          meta={(record) => [record.lugWidthId?.label ? `${record.lugWidthId.label} lugs` : null, record.dimensions].filter(Boolean).join(' · ') || null}
          warn={(record) => (brand?.compatibilityMode === 'lugWidth' && !record.lugWidthId ? 'No lug width' : null)}
          {...handlers('size')}
        />
      </div>

      <Modal
        open={Boolean(editing)}
        title={
          editing
            ? editing.record
              ? `Edit ${editing.record.name ?? editing.record.label}`
              : `Add ${LEVELS[editing.level].singular}`
            : ''
        }
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <RecordForm
            key={`${editing.level}-${editing.record?._id ?? 'new'}`}
            level={editing.level}
            record={editing.record}
            parent={editing.parent}
            brand={brand}
            onSaved={saved}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling ? `${toggling.record.isActive ? 'Deactivate' : 'Activate'} ${toggling.record.name ?? toggling.record.label}?` : ''}
        message={
          toggling?.record.isActive
            ? 'It disappears from Find My Strap, together with everything under it. Existing orders and mappings are kept.'
            : 'It appears in Find My Strap again.'
        }
        confirmLabel={toggling?.record.isActive ? 'Deactivate' : 'Activate'}
        tone={toggling?.record.isActive ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(null)}
      />
    </div>
  )
}
