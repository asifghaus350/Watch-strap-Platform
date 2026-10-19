import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { settingsApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { SelectField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import PageHeader from '../components/PageHeader'

/** What each section is, in the admin's words. */
const SECTION_INFO = {
  hero: ['Hero banner', 'The big heading and picture at the top, with the watch picker right below'],
  strap_types: ['Strap types', 'Leather, suede, sailcloth… from your strap-type categories'],
  best_sellers: ['Best sellers', 'Products marked or selling as best sellers'],
  lug_widths: ['Lug widths', 'One button per lug width'],
  new_arrivals: ['New arrivals', 'Products added recently or marked new'],
  smartwatch_brands: ['Smartwatch brands', 'Apple, Garmin… smartwatch brands'],
  craft_story: ['Our story', 'A short paragraph about how the straps are made'],
  on_sale: ['On sale', 'Products with a sale price'],
  reviews: ['Customer reviews', 'Store rating and the latest 4 and 5 star reviews'],
  newsletter: ['Newsletter sign-up', 'An email box to join the newsletter'],
  trust: ['Trust promises', 'Warranty, delivery and fit promises'],
}

const HAS_EYEBROW = (type) => !['craft_story', 'trust'].includes(type)

function SectionRow({ section, index, count, error, onChange, onMove }) {
  const [name, description] = SECTION_INFO[section.type] ?? [section.type, '']
  const id = `section-${section.type}`

  return (
    <li className={`rounded-card border bg-surface p-4 sm:p-5 ${section.isVisible ? 'border-line' : 'border-dashed border-line/80 bg-paper/60'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sand text-xs font-semibold">{index + 1}</span>
          <div className="min-w-0">
            <h2 className="font-sans text-base font-semibold">{name}</h2>
            <p className="text-xs text-muted">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            className="rounded-full p-2 hover:bg-sand disabled:opacity-30"
            aria-label={`Move ${name} up`}
          >
            <Icon name="chevronUp" className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === count - 1}
            className="rounded-full p-2 hover:bg-sand disabled:opacity-30"
            aria-label={`Move ${name} down`}
          >
            <Icon name="chevronDown" className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={`${id}-title`}
            label="Heading"
            maxLength={120}
            value={section.title}
            error={error}
            onChange={(event) => onChange({ title: event.target.value })}
          />
          {HAS_EYEBROW(section.type) ? (
            <TextField
              id={`${id}-eyebrow`}
              label="Small line above (optional)"
              maxLength={60}
              value={section.eyebrow}
              onChange={(event) => onChange({ eyebrow: event.target.value })}
            />
          ) : null}
          {section.limit !== undefined ? (
            <SelectField
              id={`${id}-limit`}
              label="Products to show"
              value={String(section.limit)}
              onChange={(event) => onChange({ limit: Number(event.target.value) })}
              options={[4, 8, 12].map((value) => ({ value: String(value), label: `${value} products` }))}
            />
          ) : null}
        </div>
        <ToggleField id={`${id}-visible`} label="Show" checked={section.isVisible} onChange={(isVisible) => onChange({ isVisible })} />
      </div>
      {section.type === 'hero' ? (
        <div className="mt-4">
          <ImageUploader
            label="Hero photo (optional)"
            hint="A wide photo of your straps, at least 1600 px across. Without one, the store's own drawing is shown. Use only your own photos."
            value={section.image ? [section.image] : []}
            onChange={(images) => onChange({ image: images[0] ?? '' })}
            max={1}
          />
        </div>
      ) : null}
    </li>
  )
}

function SectionsEditor({ initial, onSaved }) {
  const [sections, setSections] = useState(initial)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const changed = JSON.stringify(sections) !== JSON.stringify(initial)

  const update = (index, changes) => setSections(sections.map((section, i) => (i === index ? { ...section, ...changes } : section)))
  const move = (index, step) => {
    const next = [...sections]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    setSections(next)
  }

  const save = async () => {
    const found = {}
    sections.forEach((section) => {
      if (!section.title.trim()) found[section.type] = 'Enter a heading'
    })
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return setFormError('Every section needs a heading, even a hidden one.')
    if (!sections.some((section) => section.isVisible)) return setFormError('Show at least one section.')

    setSaving(true)
    try {
      const payload = sections.map(({ type, title, eyebrow, isVisible, limit, image }) => ({
        type,
        title: title.trim(),
        eyebrow: (eyebrow ?? '').trim(),
        isVisible,
        ...(limit !== undefined ? { limit } : {}),
        ...(type === 'hero' ? { image: image ?? '' } : {}),
      }))
      const { data } = await settingsApi.update({ homepageSections: payload })
      onSaved(data)
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}
      <ol className="space-y-3" aria-label="Homepage sections, top to bottom">
        {sections.map((section, index) => (
          <SectionRow
            key={section.type}
            section={section}
            index={index}
            count={sections.length}
            error={errors[section.type]}
            onChange={(changes) => update(index, changes)}
            onMove={(step) => move(index, step)}
          />
        ))}
      </ol>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-card sm:border">
        {changed ? <span className="mr-auto text-sm text-muted">Unsaved changes</span> : null}
        <Button variant="outline" onClick={() => setSections(initial)} disabled={!changed || saving}>
          Undo changes
        </Button>
        <Button onClick={save} loading={saving} disabled={!changed}>
          Save homepage
        </Button>
      </div>
    </div>
  )
}

export default function HomepagePage() {
  useDocumentTitle('Homepage · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => settingsApi.get().then((envelope) => envelope.data) })

  return (
    <div>
      <PageHeader
        title="Homepage"
        description="Choose which sections appear on the homepage, in what order, and their headings."
        actions={
          <Button to="/" variant="outline" target="_blank" rel="noreferrer">
            View homepage
          </Button>
        }
      />
      {settings.isError ? (
        <ErrorState error={settings.error} onRetry={settings.refetch} />
      ) : settings.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-36 w-full" />
          ))}
        </div>
      ) : (
        <SectionsEditor
          key={settings.data.updatedAt ?? 'defaults'}
          initial={settings.data.homepageSections}
          onSaved={(data) => {
            queryClient.setQueryData(['settings'], data)
            toast.show('Homepage saved')
          }}
        />
      )}
    </div>
  )
}
