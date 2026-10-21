import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'

import Icon from '../common/Icon'
import { MenuLinks } from './MegaMenu'

/** Slide-in drawer for phones and tablets, with one accordion per section. */
export default function MobileMenu({ open, onClose, sections, section = 'straps' }) {
  const [expanded, setExpanded] = useState(null)

  useEffect(() => {
    if (!open) return undefined

    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  // Rendered in <body>: the sticky header's backdrop blur would otherwise
  // make this "fixed" drawer only as tall as the header.
  return createPortal(
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={onClose} />

      <div className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm flex-col bg-surface shadow-xl">
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <span className="font-display text-lg">Menu</span>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-sand" aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* Straps or Watches (M11): the menu below is the chosen half's. */}
          <div className="mb-4 grid grid-cols-2 rounded-full border border-line bg-surface p-1 text-sm font-semibold" role="group" aria-label="Shop">
            {[
              ['straps', 'Straps', '/', 'strap'],
              ['watches', 'Watches', '/reborn', 'watch'],
            ].map(([key, label, to, icon]) => (
              <Link
                key={key}
                to={to}
                onClick={onClose}
                aria-current={key === section ? 'true' : undefined}
                className={`flex items-center justify-center gap-2 rounded-full py-2.5 ${key === section ? 'bg-brand text-white shadow-sm' : 'text-ink-soft'}`}
              >
                <Icon name={icon} className="size-4" />
                {label}
              </Link>
            ))}
          </div>

          <Link
            to={section === 'watches' ? '/reborn/watches' : '/find-my-strap'}
            onClick={onClose}
            className="mb-4 flex items-center justify-between rounded-card bg-brand px-4 py-3 text-sm font-medium text-white"
          >
            {section === 'watches' ? 'Shop all watches' : 'Find my strap'}
            <Icon name="arrowRight" className="size-4" />
          </Link>

          <ul className="divide-y divide-line">
            {/* The big button above already opens All watches. */}
            {sections.filter((item) => item.key !== 'w-all').map((section) =>
              section.to ? (
                <li key={section.key}>
                  <Link to={section.to} onClick={onClose} className={`block py-3.5 text-sm font-medium ${section.highlight ? 'text-sale' : ''}`}>
                    {section.label}
                  </Link>
                </li>
              ) : (
                <li key={section.key}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between py-3.5 text-sm font-medium"
                    aria-expanded={expanded === section.key}
                    onClick={() => setExpanded(expanded === section.key ? null : section.key)}
                  >
                    {section.label}
                    <Icon
                      name="chevronDown"
                      className={`size-4 transition-transform ${expanded === section.key ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {expanded === section.key ? (
                    <div className="pb-3 pl-1">
                      <MenuLinks links={section.links} onNavigate={onClose} columns={false} />
                      {section.extra ? (
                        <>
                          <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-muted">{section.extra.title}</p>
                          <MenuLinks links={section.extra.links} onNavigate={onClose} columns={false} />
                        </>
                      ) : null}
                      {/* The desktop panel's call to action (Lug width guide, Find my strap, Shop all watches). */}
                      {section.feature ? (
                        <Link
                          to={section.feature.to}
                          onClick={onClose}
                          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-forest underline-offset-4 hover:underline"
                        >
                          {section.feature.label}
                          <Icon name="arrowRight" className="size-4" />
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              )
            )}
          </ul>

          {/* The header hides these two shortcuts on phones (C40). */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 text-sm font-medium">
            <Link to="/track-order" onClick={onClose} className="flex items-center gap-2 rounded-lg bg-sand px-3 py-3">
              <Icon name="truck" className="size-4" />
              Track order
            </Link>
            <Link to="/account/wishlist" onClick={onClose} className="flex items-center gap-2 rounded-lg bg-sand px-3 py-3">
              <Icon name="heart" className="size-4" />
              Wishlist
            </Link>
            {section === 'watches' ? (
              <Link to="/reborn/compare" onClick={onClose} className="col-span-2 flex items-center gap-2 rounded-lg bg-sand px-3 py-3">
                <Icon name="layers" className="size-4" />
                Compare watches
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
