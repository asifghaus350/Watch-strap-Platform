import Icon from './Icon'

/** Page numbers with the current page highlighted; collapses long ranges. */
const pageList = (page, totalPages) => {
  const pages = new Set([1, totalPages, page - 1, page, page + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)

  const withGaps = []
  sorted.forEach((p, index) => {
    if (index > 0 && p - sorted[index - 1] > 1) withGaps.push('gap-' + p)
    withGaps.push(p)
  })
  return withGaps
}

export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null

  const base = 'inline-flex size-10 items-center justify-center rounded-full text-sm transition-colors'

  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1">
      <button
        type="button"
        className={`${base} hover:bg-sand disabled:opacity-40`}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        <Icon name="chevronLeft" />
      </button>

      {pageList(page, totalPages).map((item) =>
        typeof item === 'string' ? (
          <span key={item} className="px-1 text-muted">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            aria-current={item === page ? 'page' : undefined}
            className={`${base} ${item === page ? 'bg-ink text-paper' : 'hover:bg-sand'}`}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        className={`${base} hover:bg-sand disabled:opacity-40`}
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
      >
        <Icon name="chevronRight" />
      </button>
    </nav>
  )
}
