import { Link } from 'react-router-dom'

import Icon from '../../components/common/Icon'

/** Title row for every admin screen, with an optional back link and actions. */
export default function PageHeader({ title, description, back, actions }) {
  return (
    <div className="mb-6">
      {back ? (
        <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <Icon name="chevronLeft" className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl">{title}</h1>
          {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}

/** Active / Inactive pill for records that are deactivated instead of deleted. */
export function StatusPill({ active }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-sans text-xs font-medium tracking-normal ${
        active ? 'bg-forest-soft text-forest' : 'bg-sand text-muted'
      }`}
    >
      <span className={`size-1.5 rounded-full ${active ? 'bg-forest' : 'bg-muted'}`} aria-hidden="true" />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

/** A white panel that groups related content on an admin page. */
export function Panel({ title, actions, children, className = '' }) {
  return (
    // min-w-0 lets a panel shrink inside grid and flex layouts, so wide
    // content (tables, charts) scrolls within it instead of widening the page.
    <section className={`min-w-0 rounded-card border border-line bg-surface p-5 sm:p-6 ${className}`}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="font-sans text-base font-semibold">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  )
}
