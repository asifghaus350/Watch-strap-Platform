import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { adminInventoryApi } from '../../api/endpoints'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import BulkUpdateDialog from '../components/BulkUpdateDialog'
import DownloadCsvButton from '../components/DownloadCsvButton'
import { SearchInput, TextAreaField, TextField, ToggleField } from '../components/fields'
import { Modal } from '../components/Modal'
import PageHeader, { StatusPill } from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'

const TYPE_WORDS = {
  sale: 'Sale',
  cancellation: 'Order cancelled',
  return: 'Order returned',
  adjustment: 'Correction',
  restock: 'Restock',
}

function StockLevel({ row }) {
  if (row.stock === 0) return <span className="font-semibold text-sale">0 · sold out</span>
  if (row.isLowStock) return <span className="font-semibold text-cognac-dark">{row.stock} · low</span>
  return <span>{row.stock}</span>
}

/**
 * Receive stock or correct a count. Every change needs a reason and goes
 * into the stock history; nothing is ever overwritten.
 */
function AdjustForm({ row, onSaved, onCancel }) {
  const [kind, setKind] = useState('restock') // restock | remove | add
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const amount = /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0
  const change = kind === 'remove' ? -amount : amount
  const next = row.stock + change

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = {}
    if (amount < 1) found.quantity = 'Enter a whole number of units, at least 1'
    else if (next < 0) found.quantity = `Only ${row.stock} in stock`
    if (reason.trim().length < 3) found.reason = 'Say why the stock changes, e.g. Supplier delivery'
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const { data } = await adminInventoryApi.adjust({
        variantId: row.variantId,
        change,
        type: kind === 'restock' ? 'restock' : 'adjustment',
        reason: reason.trim(),
      })
      onSaved(data)
    } catch (error) {
      setFormError(error.message)
      setSaving(false)
    }
  }

  const options = [
    { value: 'restock', title: 'Received stock', text: 'A delivery from the supplier' },
    { value: 'add', title: 'Correction: add', text: 'Found units, a count was too low' },
    { value: 'remove', title: 'Correction: remove', text: 'Damaged, lost or a count was too high' },
  ]

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm">
        <span className="font-medium">{row.product?.name}</span> · {row.sku}
        <span className="block text-muted">{row.option || '—'} · now {row.stock} in stock</span>
      </p>

      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <fieldset>
        <legend className="text-sm font-medium">What happened?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {options.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${kind === option.value ? 'border-ink ring-1 ring-ink' : 'border-line'}`}
            >
              <input
                type="radio"
                name="kind"
                checked={kind === option.value}
                onChange={() => {
                  setKind(option.value)
                  setErrors({ ...errors, quantity: undefined })
                }}
                className="mt-0.5 accent-ink"
              />
              <span>
                <span className="block font-medium">{option.title}</span>
                <span className="text-xs text-muted">{option.text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        id="quantity"
        label={kind === 'remove' ? 'Units to remove' : 'Units to add'}
        inputMode="numeric"
        value={quantity}
        onChange={(event) => {
          setQuantity(event.target.value)
          setErrors({ ...errors, quantity: undefined })
        }}
        error={errors.quantity}
        hint={amount ? `Stock becomes ${Math.max(next, 0)}` : undefined}
        data-autofocus
      />
      <TextAreaField
        id="reason"
        label="Reason"
        rows={2}
        maxLength={300}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value)
          setErrors({ ...errors, reason: undefined })
        }}
        error={errors.reason}
        placeholder={kind === 'restock' ? 'e.g. Delivery from Kanpur workshop, invoice 1043' : 'e.g. 2 straps damaged in storage'}
      />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Update stock
        </Button>
      </div>
    </form>
  )
}

function History({ row }) {
  const [page, setPage] = useState(1)
  const history = useQuery({
    queryKey: ['admin', 'inventoryHistory', row.variantId, page],
    queryFn: () => adminInventoryApi.history(row.variantId, { page, limit: 10 }),
    placeholderData: keepPreviousData,
  })

  if (history.isError) return <ErrorState error={history.error} onRetry={history.refetch} />
  if (history.isLoading) return <Skeleton className="h-48 w-full" />

  const columns = [
    { key: 'createdAt', header: 'When', render: (entry) => <span className="whitespace-nowrap">{formatDateTime(entry.createdAt)}</span> },
    {
      key: 'type',
      header: 'What',
      render: (entry) => (
        <>
          <span className="block">{TYPE_WORDS[entry.type]}</span>
          {entry.referenceId?.orderNumber ? (
            <Link to={`/admin/orders/${entry.referenceId._id}`} className="text-xs underline underline-offset-2">
              {entry.referenceId.orderNumber}
            </Link>
          ) : (
            <span className="block text-xs text-muted">{entry.reason}</span>
          )}
        </>
      ),
    },
    {
      key: 'quantity',
      header: 'Change',
      align: 'right',
      render: (entry) => (
        <span className={entry.quantity > 0 ? 'font-medium text-forest' : 'font-medium text-sale'}>
          {entry.quantity > 0 ? `+${entry.quantity}` : entry.quantity}
        </span>
      ),
    },
    { key: 'newStock', header: 'Stock', align: 'right', render: (entry) => `${entry.previousStock} → ${entry.newStock}` },
    { key: 'by', header: 'By', render: (entry) => entry.performedBy?.name ?? <span className="text-muted">Checkout</span> },
  ]

  return (
    <div className="-mx-5 sm:-mx-6">
      <DataTable
        caption={`Stock history of ${row.sku}`}
        columns={columns}
        rows={history.data.data}
        meta={history.data.meta}
        onPageChange={setPage}
        empty={{ title: 'No stock changes yet' }}
      />
    </div>
  )
}

export default function InventoryPage() {
  const [bulkOpen, setBulkOpen] = useState(false)
  useDocumentTitle('Inventory · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [adjusting, setAdjusting] = useState(null)
  const [viewing, setViewing] = useState(null)

  const params = {
    lowStock: list.get('lowStock') === 'true' ? 'true' : undefined,
    outOfStock: list.get('outOfStock') === 'true' ? 'true' : undefined,
    search: list.get('search'),
    page: list.page,
    limit: 20,
  }
  const inventory = useQuery({
    queryKey: ['admin', 'inventory', params],
    queryFn: () => adminInventoryApi.list(params),
    placeholderData: keepPreviousData,
  })

  const columns = [
    {
      key: 'product',
      header: 'Item',
      render: (row) => (
        <>
          <span className="block font-medium">{row.product?.name ?? '—'}</span>
          <span className="block text-xs text-muted">{[row.sku, row.option].filter(Boolean).join(' · ')}</span>
        </>
      ),
    },
    { key: 'price', header: 'Price', align: 'right', render: (row) => formatPrice(row.price) },
    { key: 'stock', header: 'In stock', align: 'right', render: (row) => <StockLevel row={row} /> },
    { key: 'lowStockThreshold', header: 'Alert at', align: 'right' },
    {
      key: 'waitingAlerts',
      header: 'Waiting',
      align: 'right',
      render: (row) => (row.waitingAlerts ? <span title="Customers waiting for a back-in-stock email">{row.waitingAlerts}</span> : <span className="text-muted">—</span>),
    },
    { key: 'isActive', header: 'Status', render: (row) => <StatusPill active={row.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <span className="flex justify-end gap-3 whitespace-nowrap text-sm">
          <button type="button" onClick={() => setAdjusting(row)} className="font-medium underline-offset-2 hover:underline">
            Update stock <span className="sr-only">of {row.sku}</span>
          </button>
          <button type="button" onClick={() => setViewing(row)} className="text-muted underline-offset-2 hover:text-ink hover:underline">
            History <span className="sr-only">of {row.sku}</span>
          </button>
        </span>
      ),
    },
  ]

  const saved = (entry) => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventoryHistory', adjusting.variantId] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['admin', 'product'] })
    toast.show(`${adjusting.sku}: stock is now ${entry.newStock}`)
    setAdjusting(null)
  }

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Stock for every variant, lowest first. Every change is kept in its history."
        actions={
          <div className="flex flex-wrap gap-2">
            <DownloadCsvButton kind="inventory" params={{ lowStock: params.lowStock, outOfStock: params.outOfStock, search: params.search }} />
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
              Bulk update (CSV)
            </Button>
          </div>
        }
      />
      <BulkUpdateDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onApplied={(message) => {
          toast.show(message)
          queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] })
          queryClient.invalidateQueries({ queryKey: ['admin', 'inventoryHistory'] })
        }}
      />

      <div className="mb-4 flex flex-wrap items-center gap-4">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search inventory" placeholder="SKU or product name" />
        <div className="w-56">
          <ToggleField
            id="lowStockOnly"
            label="Low stock only"
            checked={params.lowStock === 'true'}
            onChange={(checked) => list.update({ lowStock: checked ? 'true' : '', outOfStock: '' })}
          />
        </div>
        <div className="w-56">
          <ToggleField
            id="outOfStockOnly"
            label="Out of stock only"
            checked={params.outOfStock === 'true'}
            onChange={(checked) => list.update({ outOfStock: checked ? 'true' : '', lowStock: '' })}
          />
        </div>
      </div>

      <DataTable
        caption="Inventory"
        columns={columns}
        rowKey="variantId"
        rows={inventory.data?.data}
        isLoading={inventory.isLoading}
        error={inventory.error}
        onRetry={inventory.refetch}
        meta={inventory.data?.meta}
        onPageChange={list.setPage}
        empty={{
          title: params.outOfStock ? 'Nothing is out of stock' : params.lowStock ? 'Nothing is low on stock' : 'No variants match',
          text: params.outOfStock
            ? 'Every variant has at least one in stock.'
            : params.lowStock
              ? 'Every variant is above its alert level.'
              : 'Try another search.',
        }}
      />

      <Modal open={Boolean(adjusting)} title="Update stock" onClose={() => setAdjusting(null)}>
        {adjusting ? <AdjustForm key={adjusting.variantId} row={adjusting} onSaved={saved} onCancel={() => setAdjusting(null)} /> : null}
      </Modal>

      <Modal open={Boolean(viewing)} size="lg" title={viewing ? `Stock history · ${viewing.sku}` : ''} onClose={() => setViewing(null)}>
        {viewing ? <History row={viewing} /> : null}
      </Modal>
    </div>
  )
}
