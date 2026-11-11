import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, settingsApi } from '../../api/endpoints'
import { DEFAULT_SETTINGS } from '../../config/site'
import { envelope, renderWithProviders } from '../../test/render'
import { LoginPage } from './AuthPages'
import VerifyEmailBanner from '../../components/account/VerifyEmailBanner'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './EmailLinkPages'

vi.mock('../../api/endpoints', () => ({
  authApi: {
    login: vi.fn(),
    profile: vi.fn(),
    logout: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn(),
  },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
}))

const TOKEN = 'a'.repeat(64)

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  settingsApi.get.mockReturnValue(envelope({ ...DEFAULT_SETTINGS, confirmEmails: true }))
})

describe('forgot password', () => {
  it('is linked from the sign-in page', () => {
    renderWithProviders(<LoginPage />, { url: '/login' })
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password')
  })

  it('checks the email, then shows the same answer and the test-mode link', async () => {
    const user = userEvent.setup()
    authApi.forgotPassword.mockResolvedValue({
      success: true,
      message: 'If an account uses this email, we have sent it a link to reset the password.',
      data: { devUrl: `http://localhost:5173/reset-password?token=${TOKEN}` },
    })
    renderWithProviders(<ForgotPasswordPage />, { url: '/forgot-password' })

    await user.type(screen.getByLabelText('Email'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))

    expect(await screen.findByText('If an account uses this email, we have sent it a link to reset the password.')).toBeInTheDocument()
    expect(authApi.forgotPassword).toHaveBeenCalledWith('asha@example.com')
    expect(screen.getByRole('link', { name: 'Open the emailed link' })).toHaveAttribute('href', `/reset-password?token=${TOKEN}`)
  })
})

describe('reset password', () => {
  it('sets the new password, signs in and opens the account', async () => {
    const user = userEvent.setup()
    authApi.resetPassword.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', role: 'customer' }, token: 'jwt-new' }))
    renderWithProviders(
      <Routes>
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="account" element={<p>Account page</p>} />
      </Routes>,
      { url: `/reset-password?token=${TOKEN}` }
    )

    await user.type(screen.getByLabelText('New password'), 'BrandNew123')
    await user.type(screen.getByLabelText('Confirm new password'), 'BrandNew12')
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    expect(screen.getByText('The passwords do not match')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Confirm new password'), '3')
    await user.click(screen.getByRole('button', { name: 'Save password' }))

    expect(await screen.findByText('Account page')).toBeInTheDocument()
    expect(authApi.resetPassword).toHaveBeenCalledWith(TOKEN, 'BrandNew123')
    expect(localStorage.getItem('ws_token')).toBe('jwt-new')
  })

  it('offers a new link when this one has expired', async () => {
    const user = userEvent.setup()
    authApi.resetPassword.mockRejectedValue(new ApiError('This reset link has expired or was already used. Ask for a new one.', 400))
    renderWithProviders(<ResetPasswordPage />, { url: `/reset-password?token=${TOKEN}` })

    await user.type(screen.getByLabelText('New password'), 'BrandNew123')
    await user.type(screen.getByLabelText('Confirm new password'), 'BrandNew123')
    await user.click(screen.getByRole('button', { name: 'Save password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link has expired')
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('explains a link without its code', () => {
    renderWithProviders(<ResetPasswordPage />, { url: '/reset-password' })
    expect(screen.getByText(/This link is missing its code/)).toBeInTheDocument()
  })
})

describe('email verification', () => {
  it('confirms the email only after a click', async () => {
    const user = userEvent.setup()
    authApi.verifyEmail.mockResolvedValue({ success: true, message: 'Email verified. Thank you!', data: { user: { _id: 'u1' } } })
    renderWithProviders(<VerifyEmailPage />, { url: `/verify-email?token=${TOKEN}` })

    expect(authApi.verifyEmail).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm my email' }))
    expect(await screen.findByText('Email verified. Thank you!')).toBeInTheDocument()
    expect(authApi.verifyEmail).toHaveBeenCalledWith(TOKEN)
  })

  it('reminds a signed-in customer and sends the link again', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', emailVerifiedAt: null } }))
    authApi.resendVerification.mockRejectedValueOnce(new ApiError('Please wait 42 seconds before asking for another link', 429))
    authApi.resendVerification.mockResolvedValueOnce({ success: true, message: 'We have sent you a new link', data: {} })
    renderWithProviders(<VerifyEmailBanner />)

    expect(await screen.findByText('asha@example.com')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send the link again' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait 42 seconds')
    await user.click(screen.getByRole('button', { name: 'Send the link again' }))
    expect(await screen.findByText('We have sent you a new link')).toBeInTheDocument()
  })

  it('stays hidden while the store does not ask for confirmation', async () => {
    localStorage.setItem('ws_token', 'jwt')
    settingsApi.get.mockReturnValue(envelope({ ...DEFAULT_SETTINGS, confirmEmails: false }))
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', emailVerifiedAt: null } }))
    renderWithProviders(<VerifyEmailBanner />)
    await waitFor(() => expect(settingsApi.get).toHaveBeenCalled())
    await waitFor(() => expect(authApi.profile).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Send the link again' })).not.toBeInTheDocument()
  })

  it('stays hidden once the email is confirmed', async () => {
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', emailVerifiedAt: '2026-10-09' } }))
    renderWithProviders(<VerifyEmailBanner />)
    await waitFor(() => expect(authApi.profile).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Send the link again' })).not.toBeInTheDocument()
  })
})
