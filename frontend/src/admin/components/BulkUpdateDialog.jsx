import { useState } from 'react'

import { adminInventoryApi } from '../../api/endpoints'
import { Button } from '../../components/common/ui'
import { Modal } from './Modal'

/**
 * Bulk update from a CSV (admin dashboard, item 4): pick the edited
 * inventory CSV, see every change and problem, then apply. Nothing is saved
 * until "Apply", and the server refuses a file that still has problems.
 */
export default function BulkUpdateDialog({ open, onClose, onApplied }) {
  const [csv, setCsv] = useState('')
  const [fileName, setFileName] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null) // 'preview' | 'apply'

  const reset = () => {
    setCsv('')
    setFileName('')
    setResult(null)
    setError('')
  }
  const close = () => {
    reset()
    onClose()
  }

  const choose = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    reset()
    setFileName(file.name)
    const text = await file.text()
    setCsv(text)
    setBusy('preview')
    try {
      setResult((await adminInventoryApi.bulkPreview(text)).data)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(null)
    }
  }

  const apply = async () => {
    setBusy('apply')
    setError('')
    try {
      const { data, message } = await adminInventoryApi.bulkApply(csv)
      onApplied(message, data)
      close()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(null)
    }
  }

  const summary = result?.summary
  const canApply = summary && !summary.problems && summary.changed > 0

  return (
    <Modal
      open={open}
      onClose={close}
      title="Bulk update from a CSV"
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {summary ? (
            <span className="mr-auto text-sm text-muted">
              {summary.changed} to change · {summary.unchanged} unchanged{summary.problems ? ` · ${summary.problems} with problems` : ''}
            </span>
          ) : null}
          <Button variant="outline" onClick={close} disabled={busy === 'apply'}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={!canApply} loading={busy === 'apply'}>
            {summary?.problems ? 'Fix the problems first' : summary?.changed ? `Apply ${summary.changed} change${summary.changed === 1 ? '' : 's'}` : 'Apply'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>Download the inventory CSV (button above the table).</li>
          <li>In Excel or Google Sheets, change Stock, Low-stock alert at, Price (INR), Was price (INR) or Active (yes/no). Leave a cell empty to keep it.</li>
          <li>Save it as CSV and choose it here. You see every change before anything is saved.</li>
        </ol>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line p-4 text-sm hover:border-ink">
          <input type="file" accept=".csv,text/csv" onChange={choose} className="sr-only" aria-label="Choose the CSV file" />
          <span className="font-medium">{fileName || 'Choose a CSV file'}</span>
          <span className="text-muted">{busy === 'preview' ? 'Reading…' : fileName ? 'Choose another' : 'Up to 2,000 rows'}</span>
        </label>

        {error ? (
          <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2 text-sm text-sale">
            {error}
          </p>
        ) : null}

        {result ? (
          <div className="max-h-[50vh] overflow-auto rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">What the file changes</caption>
              <thead className="sticky top-0 bg-sand text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2">Line</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.rows
                  .filter((row) => row.error || row.changes.length)
                  .map((row) => (
                    <tr key={row.line} className={row.error ? 'bg-sale/5' : ''}>
                      <td className="px-3 py-2 text-muted">{row.line}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{row.sku || '—'}</td>
                      <td className="px-3 py-2">{row.product || '—'}</td>
                      <td className="px-3 py-2">
                        {row.error ? (
                          <span className="text-sale">{row.error}</span>
                        ) : (
                          <ul className="space-y-0.5">
                            {row.changes.map((change) => (
                              <li key={change.field}>
                                {change.label}: <span className="text-muted line-through">{change.from}</span> → <span className="font-medium">{change.to}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!summary.changed && !summary.problems ? <p className="p-4 text-sm text-muted">Nothing in this file is different from the store.</p> : null}
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
