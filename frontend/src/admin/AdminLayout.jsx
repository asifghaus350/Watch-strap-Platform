import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

import Icon from '../components/common/Icon'
import { useSettings } from '../hooks/useSettings'
import { useAuth } from '../context/AuthContext'
import { ADMIN_NAV } from './navigation'
import { ROLE_LABELS, can } from '../utils/permissions'

/** The sidebar groups this staff member may open (D45). */
const navFor = (user) =>
  ADMIN_NAV.map((group) => ({ ...group, items: group.items.filter((item) => can(user, item.area)) })).filter((group) => group.items.length)

function Navigation({ onNavigate }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const nav = useRef(null)

  // The sidebar scrolls: keep the current screen's link in view.
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [pathname])

  return (
    <nav ref={nav} aria-label="Admin" className="space-y-6">
      {navFor(user).map((group) => (
        <div key={group.title}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-paper/60">{group.title}</p>
          <ul className="mt-2 space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                      isActive ? 'bg-paper text-ink font-medium' : 'text-paper/80 hover:bg-white/10 hover:text-paper'
                    }`
                  }
                >
                  <Icon name={item.icon} className="size-[18px] shrink-0" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function SidebarFooter() {
  const { user, logout } = useAuth()

  return (
    <div className="border-t border-white/10 pt-4">
      <p className="truncate px-3 text-sm font-medium text-paper">{user.name}</p>
      <p className="truncate px-3 text-xs text-paper/55">
        {ROLE_LABELS[user.role]} · {user.email}
      </p>
      <div className="mt-3 space-y-0.5">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-paper/80 hover:bg-white/10 hover:text-paper"
        >
          <Icon name="external" className="size-[18px]" />
          View store
        </Link>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-paper/80 hover:bg-white/10 hover:text-paper"
        >
          <Icon name="logout" className="size-[18px]" />
          Sign out
        </button>
      </div>
    </div>
  )
}

function Brand() {
  const { storeName } = useSettings()
  return (
    <Link to="/admin" className="block px-3">
      <span className="block font-display text-xl text-paper">{storeName}</span>
      <span className="text-xs font-medium uppercase tracking-[0.16em] text-cognac-soft/80">Admin</span>
    </Link>
  )
}

/**
 * The admin shell: a dark sidebar on desktop, a slide-in menu on phones.
 * It replaces the store header and footer entirely.
 */
export default function AdminLayout() {
  const { storeName } = useSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const close = () => setMenuOpen(false)

  return (
    <div className="min-h-screen bg-paper lg:pl-64">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="theme-fixed fixed inset-y-0 left-0 z-40 hidden w-64 flex-col gap-8 overflow-y-auto bg-ink px-3 py-6 lg:flex">
        <Brand />
        <div className="flex-1">
          <Navigation />
        </div>
        <SidebarFooter />
      </aside>

      {/* Phone top bar */}
      <header className="theme-fixed sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ink px-4 text-paper lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open admin menu"
          aria-expanded={menuOpen}
          className="-ml-2 rounded-full p-2 hover:bg-white/10"
        >
          <Icon name="menu" />
        </button>
        <Link to="/admin" className="font-display text-lg">
          {storeName} <span className="font-sans text-xs uppercase tracking-wider text-paper/60">Admin</span>
        </Link>
        <Link to="/" aria-label="View store" className="-mr-2 rounded-full p-2 hover:bg-white/10">
          <Icon name="external" />
        </Link>
      </header>

      {/* Phone menu */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close admin menu" onClick={close} className="absolute inset-0 bg-black/50" />
          <div className="theme-fixed relative flex h-full w-72 max-w-[85vw] flex-col gap-8 overflow-y-auto bg-ink px-3 py-6">
            <div className="flex items-start justify-between">
              <Brand />
              <button type="button" onClick={close} aria-label="Close admin menu" className="rounded-full p-1.5 text-paper hover:bg-white/10">
                <Icon name="close" />
              </button>
            </div>
            <div className="flex-1">
              <Navigation onNavigate={close} />
            </div>
            <SidebarFooter />
          </div>
        </div>
      ) : null}

      <main id="admin-main" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
        <Outlet />
      </main>
    </div>
  )
}
