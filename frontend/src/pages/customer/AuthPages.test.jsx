import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi } from '../../api/endpoints'
import { renderWithProviders } from '../../test/render'
import { LoginPage, RegisterPage } from './AuthPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), logout: vi.fn(), profile: vi.fn() },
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
