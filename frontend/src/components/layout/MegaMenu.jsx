import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

import Icon from '../common/Icon'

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
          </div>
        </div>
      ) : null}
    </nav>
  )
}
