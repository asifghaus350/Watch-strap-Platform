import { Link } from 'react-router-dom'

import Icon from '../../components/common/Icon'

/** "+12.5% vs previous 30 days", coloured by direction. */
function Change({ value, suffix }) {
  if (value === null || value === undefined) {
    return <p className="mt-1 text-xs text-muted">No earlier sales to compare</p>
  }

  const up = value > 0
  const flat = value === 0
  return (
    <p className={`mt-1 text-xs font-medium ${flat ? 'text-muted' : up ? 'text-forest' : 'text-sale'}`}>
      {flat ? '±0%' : `${up ? '▲' : '▼'} ${Math.abs(value)}%`} <span className="font-normal text-muted">{suffix}</span>
    </p>
  )
}

/** One headline number on the dashboard or a report. */
export default function StatCard({ label, value, hint, change, changeSuffix, icon, to }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted">{label}</p>
        {icon ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sand text-ink-soft">
            <Icon name={icon} className="size-4" />
          </span>
        ) : null}
      </div>
      <p className="mt-2 font-display text-2xl tracking-tight sm:text-3xl">{value}</p>
      {change !== undefined ? <Change value={change} suffix={changeSuffix} /> : null}
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </>
  )

  const className = 'block min-w-0 rounded-card border border-line bg-surface p-5'

  return to ? (
    <Link to={to} className={`${className} transition hover:border-ink`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}
