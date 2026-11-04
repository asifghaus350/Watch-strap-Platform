import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi } from '../../api/endpoints'
import { renderWithProviders } from '../../test/render'
import { LoginPage, RegisterPage } from './AuthPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), logout: vi.fn(), profile: vi.fn(), completeTwoFactor: vi.fn() },
}))

beforeEach(() => vi.clearAllMocks())

describe('LoginPage', () => {
  it('validates before calling the API', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LoginPage />, { url: '/login' })

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByText('Enter your email')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LoginPage />, { url: '/login' })

    const password = screen.getByLabelText('Password')
    await user.type(password, 'Customer@123')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(password).toHaveValue('Customer@123')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('shows the server message on wrong credentials', async () => {
    const user = userEvent.setup()
    authApi.login.mockRejectedValue(new ApiError('Invalid email or password', 401))
    renderWithProviders(<LoginPage />, { url: '/login' })

    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
  })

  it('stores the token and returns to the home page', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({
      data: { token: 'jwt-123', user: { name: 'Asha', email: 'asha@example.com', role: 'customer' } },
    })
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'Customer@123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Other page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    expect(localStorage.getItem('ws_token')).toBe('jwt-123')
  })
})

describe('where sign-in lands', () => {
  it.each([
    ['operations', '/admin'],
    ['support', '/admin'],
    ['customer', '/'],
  ])('sends %s to %s', async (role, landing) => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({ data: { token: `jwt-${role}`, user: { name: 'Ravi', email: 'ravi@strap.house', role } } })
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.type(screen.getByLabelText('Email'), 'ravi@strap.house')
    await user.type(screen.getByLabelText('Password'), 'Staff@12345')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(new RegExp(`^${landing}$`)))
  })
})

describe('two-step sign-in', () => {
  it('asks staff for the code after the password, and only then signs in', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({ data: { twoFactorRequired: true, challenge: 'challenge-1' } })
    authApi.completeTwoFactor
      .mockRejectedValueOnce(new ApiError('That code is not right', 401))
      .mockResolvedValueOnce({ data: { token: 'jwt-owner', user: { name: 'Owner', email: 'owner@strap.house', role: 'admin' } } })
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.type(screen.getByLabelText('Email'), 'owner@strap.house')
    await user.type(screen.getByLabelText('Password'), 'Admin@12345')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    const dialog = await screen.findByRole('dialog', { name: 'Two-step sign-in' })
    expect(localStorage.getItem('ws_token')).toBeNull()
    await user.type(within(dialog).getByLabelText('Code'), '000000')
    await user.click(within(dialog).getByRole('button', { name: 'Verify and sign in' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('That code is not right')

    await user.clear(within(dialog).getByLabelText('Code'))
    await user.type(within(dialog).getByLabelText('Code'), '123456')
    await user.click(within(dialog).getByRole('button', { name: 'Verify and sign in' }))
    expect(authApi.completeTwoFactor).toHaveBeenLastCalledWith('challenge-1', '123456')
    await waitFor(() => expect(localStorage.getItem('ws_token')).toBe('jwt-owner'))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin')
  })

  it('leaves the visitor signed out when the code prompt is closed', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({ data: { twoFactorRequired: true, challenge: 'challenge-2' } })
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.type(screen.getByLabelText('Email'), 'owner@strap.house')
    await user.type(screen.getByLabelText('Password'), 'Admin@12345')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Two-step sign-in' })).getByRole('button', { name: 'Cancel' }))

    expect(await screen.findByText('Sign-in was not finished. Enter your code to sign in.')).toBeInTheDocument()
    expect(localStorage.getItem('ws_token')).toBeNull()
  })
})

describe('RegisterPage', () => {
  it('shows field errors returned by the server', async () => {
    const user = userEvent.setup()
    authApi.register.mockRejectedValue(
      new ApiError('Validation failed', 400, { email: 'An account with this email already exists' })
    )
    renderWithProviders(<RegisterPage />, { url: '/register' })

    await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'Password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('An account with this email already exists')).toBeInTheDocument()
  })
})
