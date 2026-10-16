import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'

import { Spinner } from '../components/common/ui'
import { useAuth } from '../context/AuthContext'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

function AccessDenied() {
  useDocumentTitle('Access denied')

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cognac">403</p>
        <h1 className="mt-2 text-3xl">This area is for store staff</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Your account does not have access to the admin panel. Sign in with an admin account, or head back to the store.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-ink-soft"
        >
          Back to the store
        </Link>
      </div>
    </div>
  )
}

/**
 * Lets only staff (admin, operations, support) into /admin. Visitors are sent to sign in; customers see
 * a 403 page. This guards the UI only: every admin API call is checked by
 * the server as well.
 */
export default function AdminRoute() {
  const { status, isStaff } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted">
        <Spinner />
      </div>
    )
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  if (!isStaff) return <AccessDenied />

  return <Outlet />
}
