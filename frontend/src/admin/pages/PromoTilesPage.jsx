import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { adminPromoTileApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../utils/orders'
import { PROMO_TILE_PLACEMENTS, labelOf } from '../../utils/watches'
import DataTable from '../components/DataTable'
import { FilterSelect, SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'

/** Watch Reborn promo tiles (M11 Part 2): shown inside listings and on the Watch Reborn home. */

/** A date as <input type="datetime-local"> in the viewer's time zone. */
const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16)
}

const toForm = (tile) => ({
  title: tile?.title ?? '',
  text: tile?.text ?? '',
  image: tile?.image ? [tile.image] : [],
  link: tile?.link ?? '',
  linkLabel: tile?.linkLabel ?? 'Shop now',
  placement: tile?.placement ?? 'reborn-new',
  position: String(tile?.position ?? 4),
  tone: tile?.tone ?? 'dark',
  startAt: toLocalInput(tile?.startAt),
  endAt: toLocalInput(tile?.endAt),
  isActive: tile?.isActive ?? true,
})

const check = (values) => {
  const errors = {}
  if (!values.title.trim()) errors.title = 'Enter a title'
  if (!/^(\/(?!\/)\S*|https:\/\/\S+)$/.test(values.link.trim())) errors.link = 'An address on this site (starting with /) or https'
  if (!/^\d+$/.test(values.position) || Number(values.position) > 48) errors.position = 'A whole number from 0 to 48'
  if (values.startAt && values.endAt && new Date(values.endAt) <= new Date(values.startAt)) errors.endAt = 'The end must be after the start'
  return errors
}

/** Live now, scheduled, ended or off, from the switch and the dates. */
const stateOf = (tile, now = Date.now()) => {
  if (!tile.isActive) return ['Off', 'muted']
  if (tile.startAt && new Date(tile.startAt).getTime() > now) return ['Scheduled', 'info']
  if (tile.endAt && new Date(tile.endAt).getTime() <= now) return ['Ended', 'muted']
  return ['Live', 'new']
}

function TileForm({ tile, onSaved, onCancel }) {
  const [values, setValues] = useState(() => toForm(tile))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }))
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = async (event) => {
    event.preventDefault()
    const found = check(values)
    setErrors(found)
    if (Object.keys(found).length) return
    const body = {
      title: values.title.trim(),
      text: values.text.trim(),
      image: values.image[0] ?? null,
      link: values.link.trim(),
      linkLabel: values.linkLabel.trim() || 'Shop now',
      placement: values.placement,
      position: Number(values.position),
      tone: values.tone,
      startAt: values.startAt ? new Date(values.startAt).toISOString() : null,
      endAt: values.endAt ? new Date(values.endAt).toISOString() : null,
      isActive: values.isActive,
    }
    setSaving(true)
    setFormError('')
    try {
      const { data, message } = tile ? await adminPromoTileApi.update(tile._id, body) : await adminPromoTileApi.create(body)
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
      <TextField id="tile-title" label="Title" {...text('title')} />
      <TextAreaField id="tile-text" label="Text (optional)" rows={2} {...text('text')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="tile-link" label="Link" placeholder="/reborn/brand/casio" hint="A page on this site, or https" {...text('link')} />
        <TextField id="tile-linkLabel" label="Button text" {...text('linkLabel')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField id="tile-placement" label="Shown on" options={PROMO_TILE_PLACEMENTS} {...text('placement')} />
        <TextField id="tile-position" label="After how many watches" inputMode="numeric" hint="0 puts it first" {...text('position')} />
        <SelectField
          id="tile-tone"
          label="Colours"
          options={[
            { value: 'dark', label: 'Dark green, white text' },
            { value: 'light', label: 'Sand, dark text' },
          ]}
          {...text('tone')}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="tile-start" label="Starts (optional)" type="datetime-local" {...text('startAt')} />
        <TextField id="tile-end" label="Ends (optional)" type="datetime-local" {...text('endAt')} />
      </div>
      <ImageUploader label="Background image (optional)" value={values.image} onChange={(images) => set('image', images)} max={1} />
      <ToggleField id="tile-isActive" label="Switched on" checked={values.isActive} onChange={(value) => set('isActive', value)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving}>
          {tile ? 'Save tile' : 'Add tile'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export default function PromoTilesPage() {
  useDocumentTitle('Promo tiles · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const placement = list.get('placement')
  const tiles = useQuery({
    queryKey: ['admin', 'promoTiles', placement],
    queryFn: () => adminPromoTileApi.list({ placement: placement || undefined }).then((envelope) => envelope.data),
  })
  const [editing, setEditing] = useState(null) // { tile? }
  const [deleting, setDeleting] = useState(null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'promoTiles'] })

  const toggle = async (tile) => {
    try {
      await adminPromoTileApi.setStatus(tile._id, !tile.isActive)
      refresh()
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  const columns = [
    {
      key: 'title',
      header: 'Tile',
      render: (tile) => (
        <span>
          <span className="block font-medium">{tile.title}</span>
          <span className="block text-xs text-muted">{tile.link}</span>
        </span>
      ),
    },
    { key: 'placement', header: 'Shown on', render: (tile) => `${labelOf(PROMO_TILE_PLACEMENTS, tile.placement)}, ${tile.position ? `after ${tile.position} watches` : 'first'}` },
    {
      key: 'dates',
      header: 'Dates',
      render: (tile) => (tile.startAt || tile.endAt ? `${tile.startAt ? formatDateTime(tile.startAt) : 'Now'} – ${tile.endAt ? formatDateTime(tile.endAt) : 'no end'}` : 'Always'),
    },
    {
      key: 'state',
      header: 'Status',
      render: (tile) => {
        const [label, tone] = stateOf(tile)
        return <Badge tone={tone}>{label}</Badge>
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (tile) => (
        <span className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing({ tile })}>
            Edit <span className="sr-only">{tile.title}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => toggle(tile)}>
            {tile.isActive ? 'Switch off' : 'Switch on'} <span className="sr-only">{tile.title}</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(tile)} aria-label={`Delete ${tile.title}`}>
            <Icon name="trash" className="size-4" />
          </Button>
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Promo tiles"
        description="Tiles inside the new and vintage listings (two cards wide, first page only) and on the Watch Reborn home. Use your own words and pictures: no brand artwork without permission."
        actions={
          <Button size="sm" onClick={() => setEditing({})}>
            <Icon name="plus" className="size-4" />
            Add tile
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <FilterSelect label="Shown on" value={placement} onChange={(value) => list.setFilter('placement', value)} options={PROMO_TILE_PLACEMENTS} />
      </div>
      <DataTable
        caption="Promo tiles"
        columns={columns}
        rows={tiles.data}
        isLoading={tiles.isLoading}
        error={tiles.error}
        onRetry={tiles.refetch}
        empty={{ title: 'No tiles yet', text: 'Add a tile to point shoppers at a brand, an offer or the vintage pieces.' }}
      />
      <Modal open={Boolean(editing)} title={editing?.tile ? `Edit ${editing.tile.title}` : 'Add tile'} onClose={() => setEditing(null)}>
        {editing ? (
          <TileForm
            tile={editing.tile}
            onCancel={() => setEditing(null)}
            onSaved={(data, message) => {
              refresh()
              toast.show(message)
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.title}?`}
        message="It leaves the shop straight away. To pause it instead, switch it off."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          await adminPromoTileApi.remove(deleting._id)
          refresh()
          toast.show(`${deleting.title} deleted`)
        }}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
