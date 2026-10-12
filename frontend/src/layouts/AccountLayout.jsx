import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import Avatar from '../components/account/Avatar'
import { PageLoading } from '../components/common/ui'
import VerifyEmailBanner from '../components/account/VerifyEmailBanner'
import { useAuth } from '../context/AuthContext'
import { accountContact } from '../utils/format'

const LINKS = [
  { to: '/account', label: 'Overview', end: true },
  { to: '/account/orders', label: 'Orders' },
  { to: '/account/reviews', label: 'Reviews' },
  { to: '/account/wishlist', label: 'Wishlist' },
  { to: '/account/watches', label: 'My watches' },
  { to: '/account/addresses', label: 'Addresses' },
  { to: '/account/support', label: 'Requests' },
  { to: '/account/profile', label: 'Profile' },
]

export default function AccountLayout() {
  const { user, logout } = useAuth()

  return (
    <div className="container-page py-10">
      <div className="flex items-center gap-4">
        <Avatar user={user} className="size-14 text-lg" />
        <div className="min-w-0">
          <p className="truncate text-sm text-muted">Signed in as {accountContact(user)}</p>
          <h1 className="mt-1 text-3xl sm:text-4xl">My account</h1>
        </div>
      </div>
      <VerifyEmailBanner />

      <div className="mt-8 grid gap-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Account" className="flex gap-2 overflow-x-auto lg:flex-col">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `shrink-0 rounded-full px-4 py-2 text-sm font-medium transition lg:rounded-lg ${
                  isActive ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-sand'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded-full px-4 py-2 text-left text-sm text-muted hover:bg-sand lg:rounded-lg"
          >
            Sign out
          </button>
        </nav>

        <div className="min-w-0">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
