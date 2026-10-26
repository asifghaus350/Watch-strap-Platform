import { useRef, useState } from 'react'

import { orderApi, reviewApi } from '../../api/endpoints'
import Icon from '../common/Icon'
import { Badge, Button } from '../common/ui'
import { useToast } from '../../context/ToastContext'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import { thumbnail } from '../../utils/images'
import { saveBlob } from '../../utils/download'
import { RETURN_REASONS, RETURN_STATUS, VINTAGE_REASONS, reasonLabel } from '../../utils/returns'

const MAX_PHOTOS = 3
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const day = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * Ask to return items of a delivered order (customer item 6): pick the
 * items still inside their return window, how many, and why. Photos help
 * the team when something arrived damaged (signed-in customers only).
 */
export function ReturnRequestForm({ order, guest, onSent, onCancel }) {
  const lines = order.returnable ?? []
  const [picked, setPicked] = useState({}) // index → quantity
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [images, setImages] = useState([])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef(null)

  const chosen = lines.filter((line) => picked[line.index])
  const vintage = chosen.some((line) => line.policy === 'vintage')
  const reasons = vintage ? RETURN_REASONS.filter((option) => VINTAGE_REASONS.includes(option.value)) : RETURN_REASONS

  const toggle = (line) =>
    setPicked((current) => {
      const next = { ...current }
      if (next[line.index]) delete next[line.index]
      else next[line.index] = line.left
      return next
    })

  const addPhotos = async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    if (!files.length) return
    const room = MAX_PHOTOS - images.length
    if (files.length > room) return setErrors({ ...errors, images: `You can add ${room} more photo${room === 1 ? '' : 's'}` })
    const bad = files.find((file) => !TYPES.includes(file.type) || file.size > 5 * 1024 * 1024)
    if (bad) return setErrors({ ...errors, images: `${bad.name} must be a JPG, PNG or WebP image up to 5 MB` })
    setUploading(true)
    try {
      const { data } = await reviewApi.uploadPhotos(files)
      setImages((current) => [...current, ...data.map((photo) => photo.url)])
      setErrors({ ...errors, images: undefined })
    } catch (error) {
      setErrors({ ...errors, images: error.message })
    } finally {
      setUploading(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    const found = {}
    if (!chosen.length) found.items = 'Choose at least one item'
    if (!reason || !reasons.some((option) => option.value === reason)) found.reason = vintage ? 'A vintage piece comes back only if it arrived damaged, is the wrong item or is not as described' : 'Choose why you are returning it'
    if (['damaged', 'wrong_item', 'not_as_described', 'other'].includes(reason) && details.trim().length < 10) found.details = 'Tell us what is wrong, in at least 10 characters'
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const { data, message } = await orderApi.requestReturn(order._id, {
        items: chosen.map((line) => ({ index: line.index, quantity: picked[line.index] })),
        reason,
        details: details.trim() || undefined,
        images: images.length ? images : undefined,
      })
      onSent(data, message)
    } catch (error) {
      setErrors({ form: error.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset>
        <legend className="text-sm font-medium">What are you sending back?</legend>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {lines.map((line) => {
            const id = `return-line-${line.index}`
            return (
              <li key={line.index} className="flex flex-wrap items-center gap-3 p-3">
                <input id={id} type="checkbox" checked={Boolean(picked[line.index])} onChange={() => toggle(line)} className="size-4 accent-ink" />
                <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-sand">
                  {line.image ? <img src={thumbnail(line.image)} alt="" className="size-full object-cover" /> : null}
                </div>
                <label htmlFor={id} className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">{line.productName}</span>
                  <span className="block text-xs text-muted">
                    {[line.variantName, `Return by ${day(line.until)}`].filter(Boolean).join(' · ')}
                  </span>
                </label>
                {line.left > 1 && picked[line.index] ? (
                  <select
                    aria-label={`How many of ${line.productName}`}
                    value={picked[line.index]}
                    onChange={(event) => setPicked({ ...picked, [line.index]: Number(event.target.value) })}
                    className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
                  >
                    {Array.from({ length: line.left }, (_, index) => index + 1).map((count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ))}
                  </select>
                ) : null}
              </li>
            )
          })}
        </ul>
        {errors.items ? <p className="mt-1.5 text-sm text-sale">{errors.items}</p> : null}
      </fieldset>

      <div>
        <label htmlFor="return-reason" className="block text-sm font-medium">
          Why are you returning it?
        </label>
        <select
          id="return-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={errors.reason ? 'return-reason-error' : undefined}
          className={`mt-1.5 h-12 w-full rounded-lg border bg-surface px-3 text-sm focus:outline-none ${errors.reason ? 'border-sale' : 'border-line focus:border-ink'}`}
        >
          <option value="">Choose a reason</option>
          {reasons.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {errors.reason ? (
          <p id="return-reason-error" className="mt-1.5 text-sm text-sale">
            {errors.reason}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="return-details" className="block text-sm font-medium">
          Tell us more {['damaged', 'wrong_item', 'not_as_described', 'other'].includes(reason) ? '' : '(optional)'}
        </label>
        <textarea
          id="return-details"
          rows={3}
          maxLength={1000}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          aria-invalid={Boolean(errors.details)}
          aria-describedby={errors.details ? 'return-details-error' : undefined}
          className={`mt-1.5 w-full rounded-lg border bg-surface px-3 py-2 text-sm focus:outline-none ${errors.details ? 'border-sale' : 'border-line focus:border-ink'}`}
          placeholder="e.g. The buckle came bent, or the strap is too short for my wrist"
        />
        {errors.details ? (
          <p id="return-details-error" className="mt-1.5 text-sm text-sale">
            {errors.details}
          </p>
        ) : null}
      </div>

      {guest ? null : (
        <div>
          <p className="text-sm font-medium">Photos (optional)</p>
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Return photos">
            {images.map((src, index) => (
              <li key={src} className="relative size-20 overflow-hidden rounded-lg bg-sand">
                <img src={thumbnail(src)} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages(images.filter((image) => image !== src))}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute right-1 top-1 rounded-full bg-ink/70 p-1 text-paper hover:bg-ink"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </li>
            ))}
            {images.length < MAX_PHOTOS ? (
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
          <input ref={fileInput} type="file" accept={TYPES.join(',')} multiple onChange={addPhotos} className="sr-only" tabIndex={-1} aria-hidden="true" />
          {errors.images ? <p className="mt-1.5 text-sm text-sale">{errors.images}</p> : null}
        </div>
      )}

      {errors.form ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2 text-sm text-sale">
          {errors.form}
        </p>
      ) : null}

      <p className="text-xs text-muted">Please do not post anything yet: our team checks your request and tells you how to send it back.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving} disabled={uploading}>
          Send return request
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** One return request on the order page: where it stands and what the team said. */
export function ReturnRequestCard({ request, orderId, onChanged }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const status = RETURN_STATUS[request.status]

  const downloadNote = async () => {
    setBusy(true)
    try {
      const { blob, filename } = await orderApi.creditNote(orderId, request._id)
      saveBlob(blob, filename)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const withdraw = async () => {
    setBusy(true)
    try {
      const { message } = await orderApi.cancelReturn(orderId, request._id)
      toast.show(message)
      onChanged()
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Return {request.returnNumber}</p>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted">
        Asked on {formatDateTime(request.createdAt)} · {reasonLabel(request.reason)}
      </p>
      <ul className="mt-2 text-sm text-ink-soft">
        {request.items.map((item) => (
          <li key={item.index}>
            {item.quantity} × {item.productName}
            {item.variantName ? ` (${item.variantName})` : ''}
          </li>
        ))}
      </ul>
      {request.staffMessage ? (
        <p className="mt-3 rounded-lg bg-sand px-3 py-2 text-sm">
          <span className="font-medium">From our team: </span>
          {request.staffMessage}
        </p>
      ) : null}
      {request.status === 'completed' ? (
        <p className="mt-3 text-sm text-forest">
          {request.refundAmount ? `Refund of ${formatPrice(request.refundAmount)} sent.` : 'The items are back with us.'}
        </p>
      ) : null}
      {request.creditNoteNumber ? (
        <Button size="sm" variant="outline" className="mt-3" loading={busy} onClick={downloadNote}>
          <Icon name="archive" className="size-4" />
          Download credit note ({request.creditNoteNumber})
        </Button>
      ) : null}
      {request.status === 'requested' ? (
        <Button size="sm" variant="outline" className="mt-3" loading={busy} onClick={withdraw}>
          Withdraw request
        </Button>
      ) : null}
    </li>
  )
}
