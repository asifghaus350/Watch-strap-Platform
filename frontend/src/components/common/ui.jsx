import { Link } from 'react-router-dom'

import Icon from './Icon'

const BUTTON_VARIANTS = {
  primary: 'bg-ink text-paper hover:bg-ink-soft',
  accent: 'bg-accent text-white hover:bg-accent-hover',
  outline: 'border border-ink/20 bg-surface text-ink hover:border-ink',
  ghost: 'text-ink hover:bg-sand',
}

const BUTTON_SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
}

const buttonClass = (variant, size, className = '') =>
  [
    'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className,
  ].join(' ')

/** A <button>, or a router <Link> when `to` is given. */
export function Button({ variant = 'primary', size = 'md', to, className, loading, children, ...props }) {
  const classes = buttonClass(variant, size, className)

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    )
  }

  return (
    <button {...props} className={classes} disabled={loading || props.disabled}>
      {loading ? <Spinner className="size-4" /> : null}
      {children}
    </button>
  )
}

export function Spinner({ className = 'size-5' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      role="status"
      aria-label="Loading"
    />
  )
}

/** Shown while a page's code downloads (pages that load on first visit). */
export function PageLoading({ className = 'min-h-[50vh]' }) {
  return (
    <div className={`flex items-center justify-center text-muted ${className}`}>
      <Spinner />
    </div>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-md bg-sand ${className}`} aria-hidden="true" />
}

export function EmptyState({ title, text, action }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface px-6 py-14 text-center">
      <h3 className="text-xl">{title}</h3>
      {text ? <p className="mx-auto mt-2 max-w-md text-sm text-muted">{text}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-card border border-sale/30 bg-sale/5 px-6 py-10 text-center">
      <h3 className="text-lg">Something went wrong</h3>
      <p className="mt-2 text-sm text-ink-soft">{error?.message || 'Please try again.'}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function Badge({ tone = 'neutral', children }) {
  const tones = {
    neutral: 'bg-surface/90 text-ink ring-1 ring-ink/10 dark:ring-white/40',
    sale: 'bg-sale-deep text-white',
    new: 'bg-brand text-white',
    muted: 'bg-sand text-ink-soft',
    info: 'bg-cognac-soft text-cognac-dark',
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-sans text-xs font-medium tracking-normal ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function SectionHeading({ eyebrow, title, text, action, large = false }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-cognac">{eyebrow}</p>
        ) : null}
        <h2 className={large ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'}>{title}</h2>
        {text ? <p className="mt-2 max-w-2xl text-ink-soft">{text}</p> : null}
      </div>
      {action ? (
        <Link
          to={action.to}
          className={
            large
              ? 'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:border-ink'
              : 'inline-flex shrink-0 items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink'
          }
        >
          {action.label}
          <Icon name="arrowRight" className="size-4" />
        </Link>
      ) : null}
    </div>
  )
}
