import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, catalogApi, settingsApi, watchApi } from '../../api/endpoints'
import { DEFAULT_SETTINGS } from '../../config/site'
import { LoginPage } from '../../pages/customer/AuthPages'
import { envelope, renderWithProviders } from '../../test/render'
import Header from '../layout/Header'

vi.mock('../../api/endpoints', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), profile: vi.fn(), logout: vi.fn(), requestOtp: vi.fn(), verifyOtp: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  catalogApi: { categories: vi.fn(), collections: vi.fn(), lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
}))

const codeSent = envelope({ phone: '9845012345', expiresIn: 300, resendIn: 30, devCode: '482913' })
const meera = { _id: 'u1', name: 'Meera Iyer', phone: '9845012345', role: 'customer' }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  settingsApi.get.mockReturnValue(envelope(DEFAULT_SETTINGS))
  for (const fn of Object.values(catalogApi)) fn.mockReturnValue(envelope([]))
  watchApi.brands.mockReturnValue(envelope([]))
})

describe('header account menu', () => {
  it('offers sign-in to a guest and creates an account by mobile number', async () => {
    const user = userEvent.setup()
    authApi.requestOtp.mockReturnValue(codeSent)
    authApi.verifyOtp
      .mockReturnValueOnce(envelope({ needsName: true }))
      .mockReturnValueOnce(envelope({ user: meera, token: 'jwt', created: true }))
    renderWithProviders(<Header />)

    await user.click(screen.getByRole('button', { name: 'Account' }))
    expect(screen.getByText('Welcome')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Track my order' })).toHaveAttribute('href', '/track-order')
    await user.click(screen.getByRole('button', { name: 'Login / Sign up' }))

    const dialog = screen.getByRole('dialog', { name: 'Login or sign up' })
    await user.type(within(dialog).getByLabelText('Mobile number'), '98450 12345')
    await user.click(within(dialog).getByRole('button', { name: 'Get OTP' }))
    expect(authApi.requestOtp).toHaveBeenCalledWith('9845012345')

    // Test mode shows the code, since no SMS is sent.
    expect(await within(dialog).findByText('Test mode, no SMS is sent. Your code is 482913.')).toBeInTheDocument()
    expect(within(dialog).getByText(/^Resend code in \d+s$/)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Verification code'), '482913')
    await user.click(within(dialog).getByRole('button', { name: 'Verify and continue' }))

    await user.type(await within(dialog).findByLabelText('Full name'), 'Meera Iyer')
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))

    expect(authApi.verifyOtp).toHaveBeenLastCalledWith({ phone: '9845012345', code: '482913', name: 'Meera Iyer' })
    expect(await screen.findByText(`Welcome to ${DEFAULT_SETTINGS.storeName}, Meera Iyer`)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('token') ?? Object.values(localStorage).join()).toContain('jwt')

    // Signed in: the menu shows the account and its mobile number.
    await user.click(screen.getByRole('button', { name: 'Account, Meera' }))
    expect(screen.getByText('+91 98450 12345')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('checks the number before asking for a code', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Header />)

    await user.click(screen.getByRole('button', { name: 'Account' }))
    await user.click(screen.getByRole('button', { name: 'Login / Sign up' }))
    await user.type(screen.getByLabelText('Mobile number'), '12345')
    await user.click(screen.getByRole('button', { name: 'Get OTP' }))

    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeInTheDocument()
    expect(authApi.requestOtp).not.toHaveBeenCalled()
  })
})

describe('login page with a mobile number', () => {
  it('shows a wrong code and lets the number be changed', async () => {
    const user = userEvent.setup()
    authApi.requestOtp.mockReturnValue(codeSent)
    authApi.verifyOtp.mockRejectedValue(new ApiError('That code is not right. 4 tries left.', 400))
    renderWithProviders(<LoginPage />, { url: '/login' })

    await user.click(screen.getByRole('button', { name: 'Mobile number' }))
    await user.type(screen.getByLabelText('Mobile number'), '9845012345')
    await user.click(screen.getByRole('button', { name: 'Get OTP' }))
    await user.type(await screen.findByLabelText('Verification code'), '111111')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right. 4 tries left.')

    await user.click(screen.getByRole('button', { name: 'Change number' }))
    expect(screen.getByLabelText('Mobile number')).toHaveValue('9845012345')
  })

  it('signs in an existing account and goes back home', async () => {
    const user = userEvent.setup()
    authApi.requestOtp.mockReturnValue(codeSent)
    authApi.verifyOtp.mockReturnValue(envelope({ user: meera, token: 'jwt', created: false }))
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.click(screen.getByRole('button', { name: 'Mobile number' }))
    await user.type(screen.getByLabelText('Mobile number'), '9845012345')
    await user.click(screen.getByRole('button', { name: 'Get OTP' }))
    await user.type(await screen.findByLabelText('Verification code'), '482913')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))

    expect(await screen.findByText('Other page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
  })
})
