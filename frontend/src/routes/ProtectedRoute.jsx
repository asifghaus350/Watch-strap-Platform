import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { Spinner } from '../components/common/ui'
import { useAuth } from '../context/AuthContext'

/**
 * Sends visitors to /login and brings them back afterwards. This only
 * guards the UI: the API checks the token on every request anyway.
 */
export default function ProtectedRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex justify-center py-24 text-muted">
        <Spinner />
      </div>
    )
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  return <Outlet />
}
