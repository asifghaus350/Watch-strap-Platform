import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ConfirmDialog, Modal } from '../../../components/common/Modal'
import FormField from '../../../components/common/FormField'
import Icon from '../../../components/common/Icon'
import { Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import WatchPicker from '../../../components/compatibility/WatchPicker'
import { useToast } from '../../../context/ToastContext'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { finderLink, useMyWatches } from '../../../hooks/useMyWatches'
import { useLugWidths } from '../../../hooks/queries'

const EMPTY = { brand: null, series: null, model: null, size: null }

function AddWatchForm({ onDone }) {
  const toast = useToast()
  const { add } = useMyWatches()
  const { data: widths = [] } = useLugWidths()
  const [mode, setMode] = useState('catalogue')
  const [selection, setSelection] = useState(EMPTY)
  const [lugWidth, setLugWidth] = useState('')
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const ready = mode === 'catalogue' ? Boolean(selection.brand) : Boolean(lugWidth)

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const watch =
        mode === 'catalogue' ? Object.fromEntries(Object.entries(selection).filter(([, value]) => value)) : { lugWidth }
      const saved = await add({ ...watch, nickname: nickname.trim() })
      toast.show(`${saved.label} saved`)
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div role="group" aria-label="How to add the watch" className="grid grid-cols-2 gap-1 rounded-full bg-sand p-1 text-sm">
        {[
          ['catalogue', 'Pick my watch'],
          ['width', 'Not listed: lug width'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-full px-3 py-2 font-medium ${mode === value ? 'bg-surface shadow-sm' : 'text-ink-soft hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'catalogue' ? (
        <div>
          <WatchPicker selection={selection} onChange={(changes) => setSelection({ ...selection, ...changes })} />
          <p className="mt-2 text-xs text-muted">
            Pick as far as you know. With the model and case size we can check every strap.
          </p>
        </div>
      ) : (
        <div>
          <label htmlFor="watch-lug-width" className="block text-sm font-medium">
            Lug width
          </label>
          <select
            id="watch-lug-width"
            value={lugWidth}
            onChange={(event) => setLugWidth(event.target.value)}
            className="mt-1.5 h-12 w-full rounded-lg border border-line bg-surface px-4 text-sm focus:border-ink focus:outline-none"
          >
            <option value="">Choose…</option>
            {widths.map((width) => (
              <option key={width._id} value={width.label}>
                {width.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">
            The gap between the lugs, in millimetres.{' '}
            <Link to="/blog/find-your-lug-width" className="underline underline-offset-2">
              How to measure
            </Link>
          </p>
        </div>
      )}

      <FormField
        id="watch-nickname"
        label="Nickname (optional)"
        placeholder="e.g. Daily wear"
        maxLength={60}
        value={nickname}
        onChange={(event) => setNickname(event.target.value)}
      />

      {error ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {error}
        </p>
      ) : null}
      <Button className="w-full" size="lg" disabled={!ready} loading={busy} onClick={save}>
        Save watch
      </Button>
    </div>
  )
}

function WatchCard({ watch, onRename, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [nickname, setNickname] = useState(watch.nickname)

  return (
    <li className="rounded-card border border-line bg-surface p-5">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sand">
          <Icon name="watch" />
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                onRename(nickname.trim())
                  .then(() => setEditing(false))
                  .catch(() => {})
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <div className="min-w-0 flex-1">
                <FormField
                  id={`nickname-${watch._id}`}
                  label="Nickname"
                  maxLength={60}
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                />
              </div>
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          ) : (
            <>
              {watch.nickname ? <p className="font-medium">{watch.nickname}</p> : null}
              <p className={watch.nickname ? 'text-sm text-ink-soft' : 'font-medium'}>{watch.label}</p>
              <p className="mt-1 text-xs text-muted">
                {watch.lugWidth
                  ? `${watch.lugWidth.label} lugs`
                  : watch.brand?.compatibilityMode === 'explicit'
                    ? 'Bands are matched to this model'
                    : 'Lug width not known yet'}
                {watch.available ? '' : ' · No longer in our catalogue'}
              </p>
            </>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button to={finderLink(watch)} size="sm">
          Find straps
        </Button>
        {editing ? null : (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            Rename <span className="sr-only">{watch.label}</span>
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onRemove}>
          Remove <span className="sr-only">{watch.label}</span>
        </Button>
      </div>
    </li>
  )
}

export default function MyWatchesPage() {
  useDocumentTitle('My watches')
  const toast = useToast()
  const { watches, isLoading, isError, error, refetch, rename, remove } = useMyWatches()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">My watches</h2>
          <p className="mt-1 text-sm text-muted">Save your watches once, then find straps for each in one click.</p>
        </div>
        {watches.length ? (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Icon name="plus" className="size-4" />
            Add a watch
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : watches.length === 0 ? (
          <EmptyState
            title="No watches saved yet"
            text="Add the watches you wear and we will show the straps that fit each one."
            action={<Button onClick={() => setAdding(true)}>Add a watch</Button>}
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {watches.map((watch) => (
              <WatchCard
                key={watch._id}
                watch={watch}
                onRename={async (nickname) => {
                  try {
                    await rename(watch._id, nickname)
                    toast.show('Watch renamed')
                  } catch (err) {
                    toast.show(err.message, { tone: 'error' })
                    throw err
                  }
                }}
                onRemove={() => setRemoving(watch)}
              />
            ))}
          </ul>
        )}
      </div>

      <Modal open={adding} title="Add a watch" onClose={() => setAdding(false)}>
        {adding ? <AddWatchForm onDone={() => setAdding(false)} /> : null}
      </Modal>
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this watch?"
        message={removing ? `${removing.nickname || removing.label} will no longer be in My watches.` : ''}
        confirmLabel="Remove"
        onConfirm={async () => {
          await remove(removing._id)
          toast.show('Watch removed')
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  )
}
