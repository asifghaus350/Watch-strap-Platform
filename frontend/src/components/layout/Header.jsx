import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { fillAnnouncement, useSettings } from '../../hooks/useSettings'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useMenu } from '../../hooks/useMenu'
import { accountContact } from '../../utils/format'
import AuthModal from '../auth/AuthModal'
import Icon from '../common/Icon'
import MegaMenu from './MegaMenu'
import MobileMenu from './MobileMenu'

function AnnouncementBar() {
  const settings = useSettings()
  const { isVisible, messages } = settings.announcement
  if (!isVisible || !messages.length) return null

  return (
    <div className="bg-forest text-xs text-forest-soft">
      <ul className="container-page flex h-9 items-center justify-center gap-8 overflow-hidden">
        {messages.map((text, index) => (
          <li key={`${index}-${text}`} className={index > 0 ? 'hidden md:block' : ''}>
            {fillAnnouncement(text, settings)}
          </li>
        ))}
      </ul>
    </div>
  )
}

function SearchForm({ id, className = '' }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [term, setTerm] = useState(searchParams.get('search') || '')

  const submit = (event) => {
    event.preventDefault()
    const query = term.trim()
    navigate(query ? `/shop?search=${encodeURIComponent(query)}` : '/shop')
  }

  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        Search straps
      </label>
      <input
        id={id}
        type="search"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        placeholder="Search leather, 20mm, Apple Watch…"
        className="h-11 w-full rounded-full border border-line bg-paper pl-11 pr-4 text-sm placeholder:text-muted focus:border-ink focus:outline-none"
      />
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </form>
  )
}

const GUEST_LINKS = [
  ['Track my order', '/account/orders'],
  ['Wishlist', '/account/wishlist'],
  ['Find My Strap', '/find-my-strap'],
  ['Help & FAQs', '/faq'],
]

const ACCOUNT_LINKS = [
  ['My account', '/account'],
  ['My orders', '/account/orders'],
  ['Wishlist', '/account/wishlist'],
  ['Addresses', '/account/addresses'],
  ['My requests', '/account/support'],
  ['Profile', '/account/profile'],
]

/** The account menu: sign-in for guests, account links once signed in. */
function AccountLink() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const menu = useRef(null)

  // A click outside the menu or Escape closes it.
  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (!menu.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const links = isAuthenticated ? ACCOUNT_LINKS : GUEST_LINKS

  return (
    <div className="relative" ref={menu}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full p-2.5 hover:bg-sand"
        aria-label="Account"
      >
        <Icon name="user" />
        {isAuthenticated ? <span className="hidden max-w-28 truncate text-sm font-medium xl:inline">{user.name}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-card border border-line bg-surface p-2 shadow-lg">
          {isAuthenticated ? (
            <div className="px-3 py-2">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted">{accountContact(user)}</p>
            </div>
          ) : (
            <div className="px-3 pb-3 pt-2">
              <p className="font-display text-lg">Welcome</p>
              <p className="mt-0.5 text-xs text-muted">Sign in to see your orders, wishlist and saved addresses.</p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setSigningIn(true)
                }}
                className="mt-3 w-full rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink/90"
              >
                Login / Sign up
              </button>
            </div>
          )}
          {isAdmin ? (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="mb-1 block rounded-md bg-forest px-3 py-2 text-sm font-medium text-white hover:bg-forest/90"
            >
              Admin panel
            </Link>
          ) : null}
          <div className="border-t border-line pt-1">
            {links.map(([label, to]) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-2 text-sm hover:bg-sand"
              >
                {label}
              </Link>
            ))}
          </div>
          {isAuthenticated ? (
            <>
              <div className="my-1 border-t border-line" />
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  logout()
                }}
                className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-sand"
              >
                Sign out
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <AuthModal open={signingIn} onClose={() => setSigningIn(false)} />
    </div>
  )
}

function CartLink() {
  const { count } = useCart()

  return (
    <Link
      to="/cart"
      className="relative rounded-full p-2.5 hover:bg-sand"
      aria-label={count ? `Cart, ${count} ${count === 1 ? 'item' : 'items'}` : 'Cart'}
    >
      <Icon name="bag" />
      {count ? (
        <span className="absolute right-0.5 top-0.5 flex min-w-5 items-center justify-center rounded-full bg-cognac px-1 text-[11px] font-semibold leading-5 text-white">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  )
}

export default function Header() {
  const { storeName } = useSettings()
  const sections = useMenu()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur">
      <AnnouncementBar />

      <div className="container-page flex h-16 items-center gap-3 lg:h-20 lg:gap-8">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="-ml-2 rounded-full p-2.5 hover:bg-sand lg:hidden"
          aria-label="Open menu"
        >
          <Icon name="menu" />
        </button>

        <Link to="/" className="shrink-0 font-display text-xl font-semibold tracking-tight lg:text-2xl">
          {storeName}
        </Link>

        <SearchForm id="site-search" className="hidden flex-1 md:block lg:max-w-xl" />

        <div className="ml-auto flex items-center gap-1">
          <Link
            to="/find-my-strap"
            className="mr-2 hidden items-center gap-2 rounded-full bg-forest px-4 py-2.5 text-sm font-medium text-white hover:bg-forest/90 lg:inline-flex"
          >
            <Icon name="watch" className="size-4" />
            Find my strap
          </Link>
          <AccountLink />
          <CartLink />
        </div>
      </div>

      <div className="container-page pb-3 md:hidden">
        <SearchForm id="site-search-mobile" />
      </div>

      <MegaMenu sections={sections} />
      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} sections={sections} />
      <div className="border-b border-line" />
    </header>
  )
}
