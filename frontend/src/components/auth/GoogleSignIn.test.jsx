import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import { LoginPage } from '../../pages/customer/AuthPages'
import ProfilePage from '../../pages/customer/account/ProfilePage'
import { envelope, renderWithProviders } from '../../test/render'

vi.mock('../../api/endpoints', () => ({
  authApi: {
    login: vi.fn(),
    profile: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    googleConfig: vi.fn(),
    google: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    uploadAvatar: vi.fn(),
  },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
}))

let googleCallback = null
const gsi = { initialize: vi.fn((options) => (googleCallback = options.callback)), renderButton: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  // Google's script is set up once per page; later buttons reuse the first callback.
  window.google = { accounts: { id: gsi } }
})

afterEach(() => {
  delete window.google
})

describe('Google sign-in', () => {
  it('stays hidden when the store has not set it up', async () => {
    authApi.googleConfig.mockReturnValue(envelope({ enabled: false, clientId: null }))
    renderWithProviders(<LoginPage />, { url: '/login' })

    await waitFor(() => expect(authApi.googleConfig).toHaveBeenCalled())
    expect(gsi.renderButton).not.toHaveBeenCalled()
  })

  it('shows Google’s button and signs in with the token it returns', async () => {
    authApi.googleConfig.mockReturnValue(envelope({ enabled: true, clientId: 'client-1.apps.googleusercontent.com' }))
    authApi.google.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Meera Iyer', role: 'customer' }, token: 'jwt-google', created: true }))
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await waitFor(() => expect(gsi.renderButton).toHaveBeenCalled())
    expect(gsi.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'client-1.apps.googleusercontent.com' }))

    await act(async () => googleCallback({ credential: 'google-id-token' }))

    expect(authApi.google).toHaveBeenCalledWith('google-id-token')
    expect(localStorage.getItem('ws_token')).toBe('jwt-google')
    expect(await screen.findByText('Other page')).toBeInTheDocument()
  })

  it('shows why Google sign-in failed', async () => {
    authApi.googleConfig.mockReturnValue(envelope({ enabled: true, clientId: 'client-1.apps.googleusercontent.com' }))
    authApi.google.mockRejectedValue(new ApiError('This email is linked to a different Google account.', 409))
    renderWithProviders(<LoginPage />, { url: '/login' })

    await waitFor(() => expect(gsi.renderButton).toHaveBeenCalled())
    await act(async () => googleCallback({ credential: 'google-id-token' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This email is linked to a different Google account.')
  })
})

describe('sign out of all devices', () => {
  function SignedIn() {
    const { user } = useAuth()
    return user ? <ProfilePage /> : <p>Signed out</p>
  }

  it('asks first, ends every session and goes to sign in', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(
      envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', emailVerifiedAt: '2026-10-09', googleId: 'g-1', hasPassword: true } })
    )
    authApi.logoutAll.mockReturnValue(envelope(null))
    renderWithProviders(
      <Routes>
        <Route path="account/profile" element={<SignedIn />} />
        <Route path="login" element={<p>Sign-in page</p>} />
      </Routes>,
      { url: '/account/profile' }
    )

    expect(await screen.findByText(/Connected to Google/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out of all devices' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out of all devices?' })
    await user.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }))

    expect(await screen.findByText('Sign-in page')).toBeInTheDocument()
    expect(authApi.logoutAll).toHaveBeenCalled()
    expect(localStorage.getItem('ws_token')).toBeNull()
  })
})
