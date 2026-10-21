import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

import Icon from '../common/Icon'
import { thumbnail } from '../../utils/images'

/** Link list for a menu section; colours render as swatches. */
export function MenuLinks({ links, onNavigate, columns = true }) {
  if (!links.length) return <p className="text-sm text-muted">Coming soon</p>

  return (
    <ul className={columns ? 'grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-3 lg:grid-cols-4' : 'space-y-1'}>
      {links.map((link) => (
        <li key={link.to}>
          <Link
            to={link.to}
            onClick={onNavigate}
            className="flex items-center gap-2.5 rounded-md py-1.5 text-sm text-ink-soft hover:text-ink"
          >
            {link.swatch ? (
              <span
                className="size-4 shrink-0 rounded-full border border-ink/10 dark:border-ink/40"
                style={{ backgroundColor: link.swatch }}
                aria-hidden="true"
              />
            ) : null}
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Watch Reborn brands as small cards: photo, logo or name, and what is on sale. */
function BrandCards({ links, onNavigate, columns, wide = false }) {
  if (!links.length) return <p className="text-sm text-muted">Coming soon</p>
  return (
    <ul className={!columns ? 'grid gap-3' : wide ? 'grid gap-3 sm:grid-cols-3 xl:grid-cols-5' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3'}>
      {links.map((link) => (
        <li key={link.to}>
          <Link
            to={link.to}
            onClick={onNavigate}
            aria-label={link.meta ? `${link.label}, ${link.meta}` : link.label}
            className="group flex items-center gap-3 rounded-lg border border-line bg-surface p-2.5 transition hover:border-ink hover:shadow-sm"
          >
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-sand">
              {link.image ? (
                <img src={thumbnail(link.image)} alt="" loading="lazy" className="size-full object-cover" />
              ) : link.swatch ? (
                <span
                  aria-hidden="true"
                  className="size-8 rounded-full border border-ink/10 shadow-inner dark:border-ink/40"
                  style={{ backgroundColor: link.swatch }}
                />
              ) : link.badge ? (
                <span aria-hidden="true" className="font-sans text-sm font-semibold text-ink">
                  {link.badge}
                </span>
              ) : link.icon ? (
                <Icon name={link.icon} className="size-5 text-ink-soft" />
              ) : (
                <span aria-hidden="true" className="font-display text-lg text-ink-soft">
                  {link.label.charAt(0)}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              {link.logo ? (
                <img src={thumbnail(link.logo)} alt={link.label} className="h-5 w-auto max-w-full object-contain object-left" />
              ) : (
                <span className="block font-display text-base leading-tight">{link.label}</span>
              )}
              {link.meta ? <span className="mt-0.5 line-clamp-1 block text-xs text-muted">{link.meta}</span> : null}
            </span>
            <Icon name="arrowRight" className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function PanelHeading({ title, text }) {
  return (
    <div className="mb-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cognac">{title}</p>
      {text ? <p className="mt-1 text-sm text-muted">{text}</p> : null}
    </div>
  )
}

/** A panel with brand cards (Watch Reborn), the makers beside them and a call to shop everything. */
function CardPanel({ section, onNavigate }) {
  return (
    <div
      className={`grid gap-8 ${
        section.extra && section.feature
          ? 'lg:grid-cols-[minmax(0,1fr)_16rem_17rem]'
          : section.extra || section.feature
            ? 'lg:grid-cols-[minmax(0,1fr)_17rem]'
            : ''
      }`}
    >
      <div>
        <PanelHeading title={section.title || section.label} text={section.text} />
        <BrandCards links={section.links} onNavigate={onNavigate} columns wide={section.wide} />
      </div>
      {section.extra ? (
        <div className="lg:border-l lg:border-line lg:pl-8">
          <PanelHeading title={section.extra.title} text={section.extra.text} />
          <BrandCards links={section.extra.links} onNavigate={onNavigate} columns={false} />
        </div>
      ) : null}
      {section.feature ? (
        <Link
          to={section.feature.to}
          onClick={onNavigate}
          className="group flex flex-col justify-between rounded-card bg-brand p-6 text-white"
        >
          <span>
            <span className="block font-display text-2xl leading-tight">{section.feature.title}</span>
            <span className="mt-2 block text-sm text-white/80">{section.feature.text}</span>
          </span>
          <span className="mt-6 inline-flex items-center gap-2 self-start rounded-full bg-white px-4 py-2 text-sm font-medium text-ink transition group-hover:bg-sand">
            {section.feature.label}
            <Icon name="arrowRight" className="size-4" />
          </span>
        </Link>
      ) : null}
    </div>
  )
}

/**
 * Desktop navigation. Sections open on hover or click; Escape, clicking
 * outside or navigating closes the open panel.
 */
export default function MegaMenu({ sections }) {
  const [openKey, setOpenKey] = useState(null)
  const navRef = useRef(null)

  useEffect(() => {
    if (!openKey) return undefined

    const onKey = (event) => event.key === 'Escape' && setOpenKey(null)
    const onClick = (event) => !navRef.current?.contains(event.target) && setOpenKey(null)

    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [openKey])

  const open = sections.find((section) => section.key === openKey)

  return (
    <nav
      ref={navRef}
      aria-label="Main"
      className="relative hidden border-t border-line lg:block"
      onMouseLeave={() => setOpenKey(null)}
    >
      <ul className="container-page flex items-center justify-center gap-1 xl:gap-4">
        {sections.map((section) =>
          section.to ? (
            <li key={section.key}>
              <NavLink
                to={section.to}
                className={`inline-flex h-12 items-center px-3 text-sm font-medium hover:text-ink ${section.highlight ? 'text-sale' : 'text-ink'}`}
              >
                {section.label}
              </NavLink>
            </li>
          ) : (
            <li key={section.key}>
              <button
                type="button"
                aria-expanded={openKey === section.key}
                aria-controls={`menu-${section.key}`}
                onMouseEnter={() => setOpenKey(section.key)}
                onClick={() => setOpenKey(openKey === section.key ? null : section.key)}
                className={`inline-flex h-12 items-center gap-1 px-3 text-sm font-medium transition-colors ${
                  openKey === section.key ? 'text-cognac' : 'text-ink hover:text-cognac'
                }`}
              >
                {section.label}
                <Icon name="chevronDown" className="size-4" />
              </button>
            </li>
          )
        )}
      </ul>

      {open ? (
        <div
          id={`menu-${open.key}`}
          className="absolute inset-x-0 top-full z-40 border-y border-line bg-surface shadow-lg shadow-ink/5"
        >
          <div className="container-page py-8">
            {open.links.some((link) => link.meta !== undefined) ? (
              <CardPanel section={open} onNavigate={() => setOpenKey(null)} />
            ) : (
            <div className={open.extra ? 'grid gap-10 lg:grid-cols-[1fr_16rem]' : ''}>
              <div>
                <p className="mb-4 font-display text-lg">{open.label}</p>
                <MenuLinks links={open.links} onNavigate={() => setOpenKey(null)} />
              </div>
              {open.extra ? (
                <div className="border-l border-line pl-8">
                  <p className="mb-4 font-display text-lg">{open.extra.title}</p>
                  <MenuLinks links={open.extra.links} onNavigate={() => setOpenKey(null)} columns={false} />
                </div>
              ) : null}
            </div>
            )}
          </div>
        </div>
      ) : null}
    </nav>
  )
}
