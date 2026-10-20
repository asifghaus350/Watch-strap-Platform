import { useState } from 'react'

import AddressForm from '../../../components/account/AddressForm'
import Icon from '../../../components/common/Icon'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import { useToast } from '../../../context/ToastContext'
import { useAddresses } from '../../../hooks/useAddresses'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'

const formatLines = (address) =>
  [
    address.addressLine1,
    address.addressLine2,
    `${address.city}, ${address.state} ${address.postalCode}`,
  ].filter(Boolean)

function AddressCard({ address, onEdit }) {
  const { remove, setDefault } = useAddresses()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (action, message) => {
    setBusy(true)
    try {
      await action()
      toast.show(message)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
      setBusy(false)
    }
  }

  return (
    <li className={`flex flex-col rounded-card border bg-surface p-5 ${address.isDefault ? 'border-forest/40 ring-1 ring-forest/20' : 'border-line'}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{address.fullName}</p>
        {address.isDefault ? <Badge tone="new">Default</Badge> : null}
      </div>
      <address className="mt-2 text-sm not-italic leading-relaxed text-ink-soft">
        {formatLines(address).map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
        <span className="mt-1 block">Mobile: {address.phone}</span>
      </address>

      {confirming ? (
        <div className="mt-4 rounded-lg bg-sale/5 p-3 text-sm">
          <p>Delete this address?</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="accent" loading={busy} onClick={() => run(() => remove(address._id), 'Address deleted')}>
              Delete
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-4 text-sm">
          <button type="button" onClick={onEdit} className="font-medium underline underline-offset-2">
            Edit
          </button>
          {!address.isDefault ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => setDefault(address._id), 'Default address updated')}
              className="font-medium underline underline-offset-2"
            >
              Set as default
            </button>
          ) : null}
          <button type="button" onClick={() => setConfirming(true)} className="text-muted hover:text-sale">
            Delete
          </button>
        </div>
      )}
    </li>
  )
}

export default function AddressesPage() {
  useDocumentTitle('Addresses')
  const { items, isLoading, isError, error, refetch, save } = useAddresses()
  const toast = useToast()
  // null = list, 'new' = adding, an address = editing it
  const [editing, setEditing] = useState(null)

  const submit = async (values) => {
    const id = editing === 'new' ? null : editing._id
    await save(id, values)
    toast.show(id ? 'Address updated' : 'Address saved')
    setEditing(null)
  }

  if (isError) return <ErrorState error={error} onRetry={refetch} />

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-2xl">Addresses</h2>
        {!editing && items.length > 0 ? (
          <Button size="sm" onClick={() => setEditing('new')}>
            <Icon name="plus" className="size-4" />
            Add address
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        {editing ? (
          <AddressForm
            key={editing === 'new' ? 'new' : editing._id}
            initial={editing === 'new' ? undefined : editing}
            onSubmit={submit}
            onCancel={() => setEditing(null)}
          />
        ) : isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No saved addresses"
            text="Save a delivery address now to check out faster later."
            action={<Button onClick={() => setEditing('new')}>Add an address</Button>}
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {items.map((address) => (
              <AddressCard key={address._id} address={address} onEdit={() => setEditing(address)} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
