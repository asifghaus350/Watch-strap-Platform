import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { onUnauthorized, tokenStorage } from '../api/client'
import { authApi } from '../api/endpoints'
import { isStaff } from '../utils/permissions'
import { clearRecent } from '../utils/recentlyViewed'

const AuthContext = createContext(null)

/**
 * Holds the logged-in user. The JWT lives in localStorage; on load the
 * profile is fetched to confirm the token is still valid.
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(tokenStorage.get() ? 'loading' : 'guest')

  const clearSession = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
    setStatus('guest')
    // Drop the previous account's private data so the next visitor on this
    // browser never sees it.
    clearRecent()
    for (const key of ['me', 'cart', 'wishlist', 'addresses', 'orders', 'order', 'checkoutQuote', 'myReviews', 'myWatches', 'myWatchFits', 'admin']) {
      queryClient.removeQueries({ queryKey: [key] })
    }
  }, [queryClient])

  useEffect(() => {
    const unsubscribe = onUnauthorized(clearSession)
    return () => {
      unsubscribe()
    }
  }, [clearSession])

  useEffect(() => {
    if (!tokenStorage.get()) return

    let cancelled = false

    authApi
      .profile()
      .then(({ data }) => {
        if (cancelled) return
        setUser(data.user)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!cancelled) clearSession()
      })

    return () => {
      cancelled = true
    }
  }, [clearSession])

  // Guest orders the server just moved into this account (D44), for a notice.
  const [claimedOrders, setClaimedOrders] = useState(0)

  const startSession = useCallback(({ user: nextUser, token, claimedOrders: moved = 0 }) => {
    tokenStorage.set(token)
    setUser(nextUser)
    setStatus('authenticated')
    setClaimedOrders(moved)
  }, [])

  const login = useCallback(
    async (credentials) => {
      const { data } = await authApi.login(credentials)
      startSession(data)
      return data.user
    },
    [startSession]
  )

  const register = useCallback(
    async (details) => {
      const { data } = await authApi.register(details)
      startSession(data)
      return data.user
    },
    [startSession]
  )

  /**
   * Signs in with a one-time code. A new number needs a name first: the
   * reply is then { needsName: true } and nobody is signed in yet.
   */
  const verifyOtp = useCallback(
    async (details) => {
      const { data } = await authApi.verifyOtp(details)
      if (data.needsName) return { needsName: true }
      startSession(data)
      return { user: data.user, created: data.created }
    },
    [startSession]
  )

  /** Signs in (or up) with the ID token from Google's button. */
  const signInWithGoogle = useCallback(
    async (credential) => {
      const { data } = await authApi.google(credential)
      startSession(data)
      return { user: data.user, created: data.created }
    },
    [startSession]
  )

  /** Signs out every device. The server ends all sessions, then this one forgets its token. */
  const logoutEverywhere = useCallback(async () => {
    await authApi.logoutAll()
    clearSession()
  }, [clearSession])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // The token is discarded locally either way.
    }
    clearSession()
  }, [clearSession])

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      isAdmin: user?.role === 'admin',
      // Admin, operations or support: may open the admin panel (D45).
      isStaff: isStaff(user),
      login,
      register,
      verifyOtp,
      signInWithGoogle,
      logout,
      logoutEverywhere,
      // After a profile change: the server's copy of the user.
      setUser,
      // After a password change: the new token replaces the old one.
      startSession,
      claimedOrders,
      setClaimedOrders,
    }),
    [user, status, login, register, verifyOtp, signInWithGoogle, logout, logoutEverywhere, startSession, claimedOrders]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
