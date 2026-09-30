import Icon from '../../components/common/Icon'
import { EmptyState, ErrorState, Skeleton } from '../../components/common/ui'

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' }

function SortButton({ column, sort, onSort }) {
  const active = sort?.key === column.key

  return (
    <button
      type="button"
      onClick={() => onSort(column.key)}
      className={`inline-flex items-center gap-1 font-semibold hover:text-ink ${active ? 'text-ink' : ''}`}
    >
      {column.header}
      <Icon
        name="chevronDown"
        className={`size-3.5 transition ${active ? '' : 'opacity-30'} ${active && sort.dir === 'asc' ? 'rotate-180' : ''}`}
      />
    </button>
  )
}

function Pager({ page, totalPages, total, pageSize, onPageChange }) {
  if (!total) return null

  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
      <p className="text-muted">
        Showing {from}–{to} of {total}
      </p>
      {totalPages > 1 ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            className="rounded-full border border-line p-1.5 hover:border-ink disabled:opacity-40"
          >
            <Icon name="chevronLeft" className="size-4" />
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
            className="rounded-full border border-line p-1.5 hover:border-ink disabled:opacity-40"
          >
            <Icon name="chevronRight" className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  )
}

/**
 * The admin list table. Sorting and paging are done by the server, so the
 * table only renders the page it is given and reports clicks upwards.
 *
 * columns: [{ key, header, render?(row), sortable?, align?, className? }]
 * meta:    { page, limit, total, totalPages } from the API envelope
 */
export default function DataTable({
  caption,
  columns,
  rows,
  rowKey = '_id',
  isLoading,
  error,
  onRetry,
  sort,
  onSort,
  meta,
  onPageChange,
  onRowClick,
  empty = { title: 'Nothing here yet' },
}) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />

  if (!isLoading && rows?.length === 0) {
    return <EmptyState title={empty.title} text={empty.text} action={empty.action} />
  }

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      {/* relative: keeps absolutely positioned content (sr-only labels in
          action buttons) inside the scroll area instead of widening the page. */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-b border-line bg-paper/60 text-xs uppercase tracking-wide text-muted">
              {columns.map((column) => {
                const active = sort?.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`whitespace-nowrap px-4 py-3 font-semibold ${ALIGN[column.align || 'left']}`}
                  >
                    {column.sortable && onSort ? <SortButton column={column} sort={sort} onSort={onSort} /> : column.header}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isLoading
              ? Array.from({ length: 5 }, (_, index) => (
                  <tr key={index}>
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={row[rowKey]}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? 'cursor-pointer hover:bg-paper' : ''}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`px-4 py-3.5 align-middle ${ALIGN[column.align || 'left']} ${column.className || ''}`}
                      >
                        {column.render ? column.render(row) : row[column.key]}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {meta && onPageChange && !isLoading ? (
        <Pager page={meta.page} totalPages={meta.totalPages} total={meta.total} pageSize={meta.limit} onPageChange={onPageChange} />
      ) : null}
    </div>
  )
}
