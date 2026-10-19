import { useId, useRef, useState } from 'react'

import { adminCatalogApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'
import { thumbnail } from '../../utils/images'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 5 * 1024 * 1024
const MAX_FILES = 10

/**
 * A list of image URLs: upload files (checked here first, and again by the
 * server) or paste a URL. The first image is the main one; images can be
 * reordered and removed.
 */
export default function ImageUploader({ label, value, onChange, error, hint, max = MAX_FILES }) {
  const inputId = useId()
  const fileInput = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [url, setUrl] = useState('')

  const room = max - value.length

  const upload = async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    setMessage('')
    if (files.length === 0) return

    const bad = files.find((file) => !TYPES.includes(file.type))
    if (bad) return setMessage(`${bad.name} is not a JPG, PNG or WebP image`)
    const big = files.find((file) => file.size > MAX_BYTES)
    if (big) return setMessage(`${big.name} is larger than 5 MB`)
    if (files.length > room) return setMessage(`You can add ${room} more image${room === 1 ? '' : 's'}`)

    setBusy(true)
    try {
      const { data } = await adminCatalogApi.uploadImages(files)
      onChange([...value, ...data.map((image) => image.url)])
    } catch (uploadError) {
      setMessage(uploadError.message)
    } finally {
      setBusy(false)
    }
  }

  const addUrl = () => {
    const clean = url.trim()
    if (!/^https?:\/\/\S+$/i.test(clean)) return setMessage('Enter a full image URL starting with http:// or https://')
    if (value.includes(clean)) return setMessage('This image is already added')
    setMessage('')
    onChange([...value, clean])
    setUrl('')
  }

  const move = (index, step) => {
    const next = [...value]
    const [item] = next.splice(index, 1)
    next.splice(index + step, 0, item)
    onChange(next)
  }

  const shown = message || error

  return (
    <div>
      <p id={inputId} className="text-sm font-medium">
        {label}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}

      <ul aria-labelledby={inputId} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {value.map((src, index) => (
          <li key={src} className="group relative overflow-hidden rounded-lg border border-line bg-sand">
            <img src={thumbnail(src)} alt={`Image ${index + 1}`} className="aspect-square w-full object-cover" />
            {index === 0 ? (
              <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[11px] font-medium text-paper">Main</span>
            ) : null}
            <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-ink/70 p-1.5">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move image ${index + 1} earlier`}
                  className="rounded p-1 text-paper hover:bg-white/15 disabled:opacity-30"
                >
                  <Icon name="chevronLeft" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === value.length - 1}
                  aria-label={`Move image ${index + 1} later`}
                  className="rounded p-1 text-paper hover:bg-white/15 disabled:opacity-30"
                >
                  <Icon name="chevronRight" className="size-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((item) => item !== src))}
                aria-label={`Remove image ${index + 1}`}
                className="rounded p-1 text-paper hover:bg-white/15"
              >
                <Icon name="trash" className="size-4" />
              </button>
            </div>
          </li>
        ))}

        {room > 0 ? (
          <li>
            <button
              type="button"
              onClick={() => fileInput.current.click()}
              disabled={busy}
              className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-surface text-sm text-muted transition hover:border-ink hover:text-ink disabled:opacity-60"
            >
              <Icon name={busy ? 'sparkle' : 'plus'} className={`size-6 ${busy ? 'animate-spin' : ''}`} />
              {busy ? 'Uploading…' : 'Upload images'}
            </button>
          </li>
        ) : null}
      </ul>

      <input
        ref={fileInput}
        type="file"
        accept={TYPES.join(',')}
        multiple
        onChange={upload}
        className="sr-only"
        tabIndex={-1}
        aria-label={`${label}: choose files`}
      />

      {room > 0 ? (
        <div className="mt-3 flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addUrl()
              }
            }}
            placeholder="…or paste an image URL"
            aria-label={`${label}: image URL`}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
          <Button type="button" variant="outline" size="sm" className="h-10" onClick={addUrl}>
            Add
          </Button>
        </div>
      ) : null}

      {shown ? (
        <p role="alert" className="mt-2 text-sm text-sale">
          {shown}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted">
          {max > 1 ? 'JPG, PNG or WebP, up to 5 MB each. The first image is shown on listings.' : 'JPG, PNG or WebP, up to 5 MB.'}
        </p>
      )}
    </div>
  )
}
