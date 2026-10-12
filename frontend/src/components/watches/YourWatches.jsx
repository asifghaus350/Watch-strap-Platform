import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { finderLink, sameWatch, useMyWatches } from '../../hooks/useMyWatches'
import Icon from '../common/Icon'
import { Button } from '../common/ui'

/**
 * Find My Strap: the customer's saved watches as one-click shortcuts, and a
 * button to save the watch on screen.
 */
export default function YourWatches({ selection, canSave }) {
  const { isAuthenticated } = useAuth()
  const toast = useToast()
  const { watches, add } = useMyWatches()
  const [saving, setSaving] = useState(false)

  if (!isAuthenticated) return null
  const current = watches.find((watch) => sameWatch(watch, selection))

  const save = async () => {
    setSaving(true)
    try {
      const body = Object.fromEntries(
        ['brand', 'series', 'model', 'size', 'lugWidth'].filter((key) => selection[key]).map((key) => [key, selection[key]]),
      )
      const saved = await add(body)
      toast.show(`${saved.label} saved to My Watches`)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {watches.length ? (
        <>
          <span className="text-sm text-muted">Your watches:</span>
          {watches.map((watch) => (
            <Link
              key={watch._id}
              to={finderLink(watch)}
              aria-current={current?._id === watch._id ? 'true' : undefined}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                current?._id === watch._id ? 'border-ink bg-ink text-paper' : 'border-line bg-surface hover:border-ink'
              }`}
            >
              <Icon name="watch" className="size-4 shrink-0" />
              <span className="truncate">{watch.nickname || watch.label}</span>
            </Link>
          ))}
        </>
      ) : null}
      {canSave && !current ? (
        <Button size="sm" variant="outline" loading={saving} onClick={save}>
          {saving ? null : <Icon name="plus" className="size-4" />}
          Save this watch
        </Button>
      ) : null}
      {canSave && current ? <span className="text-sm text-muted">Saved in My Watches</span> : null}
    </div>
  )
}
