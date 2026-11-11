import Icon from '../common/Icon'
import { Spinner } from '../common/ui'

/**
 * A PDF the customer can save (GST invoice, credit note): one row with a
 * file icon, the document's name and number, and a download mark. The
 * accessible name stays "Download GST invoice (WSC/26-27/00001)".
 */
export default function DocumentDownload({ title, label = title, number, busy = false, onClick, className = 'mt-4' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={`Download ${label}${number ? ` (${number})` : ''}`}
      className={`group flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-ink/30 hover:bg-sand/50 disabled:cursor-wait disabled:opacity-70 ${className}`}
    >
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md bg-sand text-cognac">
        <Icon name="file" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        {number ? <span className="block truncate text-xs text-muted">{number} · PDF</span> : null}
      </span>
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-soft group-hover:bg-surface group-hover:text-ink">
        {busy ? <Spinner className="size-4" /> : <Icon name="download" className="size-4" />}
      </span>
    </button>
  )
}
