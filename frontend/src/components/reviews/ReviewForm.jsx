import { useRef, useState } from 'react'

import { reviewApi } from '../../api/endpoints'
import FormField from '../common/FormField'
import Icon from '../common/Icon'
import { Button } from '../common/ui'
import StarInput from './StarInput'
import { thumbnail } from '../../utils/images'

const MAX_PHOTOS = 3
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

const validate = ({ rating, content }) => {
  const errors = {}
  if (!rating) errors.rating = 'Choose a rating from 1 to 5 stars'
  const length = content.trim().length
  if (length < 10) errors.content = 'Write at least 10 characters'
  else if (length > 2000) errors.content = 'Keep it under 2,000 characters'
  return errors
}

/**
 * Write or edit a review of one strap from a delivered order. Reviews are
 * checked by the store before they appear, and an edit is checked again.
 */
export default function ReviewForm({ orderId, item, review, onSaved, onCancel }) {
  const [values, setValues] = useState({
    rating: review?.rating ?? 0,
    title: review?.title ?? '',
    content: review?.content ?? '',
    images: review?.images ?? [],
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef(null)

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }

  const addPhotos = async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    if (files.length === 0) return

    const room = MAX_PHOTOS - values.images.length
    if (files.length > room) return setErrors({ ...errors, images: `You can add ${room} more photo${room === 1 ? '' : 's'}` })
    const bad = files.find((file) => !TYPES.includes(file.type) || file.size > 5 * 1024 * 1024)
    if (bad) return setErrors({ ...errors, images: `${bad.name} must be a JPG, PNG or WebP image up to 5 MB` })

    setUploading(true)
    try {
      const { data } = await reviewApi.uploadPhotos(files)
      set('images', [...values.images, ...data.map((photo) => photo.url)])
    } catch (error) {
      setErrors({ ...errors, images: error.message })
    } finally {
      setUploading(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return

    const body = { rating: values.rating, title: values.title.trim(), content: values.content.trim(), images: values.images }
    setSaving(true)
    try {
      const { data, message } = review
        ? await reviewApi.update(review._id, body)
        : await reviewApi.create({ ...body, orderId, variantId: item.variantId })
      onSaved(data, message)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="size-14 shrink-0 overflow-hidden rounded-lg bg-sand">
          {item.image ? <img src={thumbnail(item.image)} alt="" className="size-full object-cover" /> : null}
        </span>
        <span className="min-w-0 text-sm">
          <span className="block font-medium">{item.productName}</span>
          {item.variantName ? <span className="text-muted">{item.variantName}</span> : null}
        </span>
      </div>

      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <StarInput value={values.rating} onChange={(rating) => set('rating', rating)} error={errors.rating} />

      <FormField
        id="reviewTitle"
        label="Headline (optional)"
        maxLength={100}
        placeholder="e.g. Soft from day one"
        value={values.title}
        onChange={(event) => set('title', event.target.value)}
        error={errors.title}
      />

      <div>
        <label htmlFor="reviewContent" className="block text-sm font-medium">
          Your review
        </label>
        <textarea
          id="reviewContent"
          rows={5}
          maxLength={2000}
          value={values.content}
          onChange={(event) => set('content', event.target.value)}
          aria-invalid={Boolean(errors.content)}
          aria-describedby="reviewContent-help"
          placeholder="How does it fit and feel? How has it held up?"
          className={`mt-1.5 w-full rounded-lg border bg-surface px-4 py-3 text-sm focus:outline-none ${
            errors.content ? 'border-sale' : 'border-line focus:border-ink'
          }`}
        />
        <p id="reviewContent-help" className={`mt-1.5 flex justify-between gap-3 text-xs ${errors.content ? 'text-sale' : 'text-muted'}`}>
          <span>{errors.content || 'At least 10 characters.'}</span>
          <span className="text-muted">{values.content.length}/2000</span>
        </p>
      </div>

      <div>
        <p className="text-sm font-medium">Photos (optional)</p>
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Review photos">
          {values.images.map((src, index) => (
            <li key={src} className="relative size-20 overflow-hidden rounded-lg bg-sand">
              <img src={thumbnail(src)} alt={`Photo ${index + 1}`} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => set('images', values.images.filter((image) => image !== src))}
                aria-label={`Remove photo ${index + 1}`}
                className="absolute right-1 top-1 rounded-full bg-ink/70 p-1 text-paper hover:bg-ink"
              >
                <Icon name="close" className="size-3.5" />
              </button>
            </li>
          ))}
          {values.images.length < MAX_PHOTOS ? (
            <li>
              <button
                type="button"
                onClick={() => fileInput.current.click()}
                disabled={uploading}
                className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line text-xs text-muted hover:border-ink hover:text-ink disabled:opacity-60"
              >
                <Icon name="plus" className="size-5" />
                {uploading ? 'Uploading…' : 'Add photo'}
              </button>
            </li>
          ) : null}
        </ul>
        <input
          ref={fileInput}
          type="file"
          accept={TYPES.join(',')}
          multiple
          onChange={addPhotos}
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose review photos"
        />
        <p className={`mt-1.5 text-xs ${errors.images ? 'text-sale' : 'text-muted'}`}>
          {errors.images || `Up to ${MAX_PHOTOS} photos of the strap on your wrist.`}
        </p>
      </div>

      <p className="text-xs text-muted">
        Reviews are checked before they appear. Only your first name and initial are shown.
      </p>

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={uploading}>
          {review ? 'Save review' : 'Submit review'}
        </Button>
      </div>
    </form>
  )
}
