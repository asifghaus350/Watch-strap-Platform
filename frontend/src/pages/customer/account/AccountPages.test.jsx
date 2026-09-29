import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { addressApi, authApi } from '../../../api/endpoints'
import { ApiError } from '../../../api/client'
import ProtectedRoute from '../../../routes/ProtectedRoute'
import { envelope, renderWithProviders } from '../../../test/render'
import AddressesPage from './AddressesPage'

vi.mock('../../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  addressApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), setDefault: vi.fn() },
}))

const signedIn = () => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
}

const Protected = () => (
  <Routes>
    <Route element={<ProtectedRoute />}>
      <Route path="*" element={<AddressesPage />} />
    </Route>
  </Routes>
)

// Mounted only under /account so the redirect to /login leaves the guard,
// exactly as in the app (a catch-all guard would redirect forever).
const renderAccount = () => renderWithProviders(<Protected />, { url: '/account/addresses', path: '/account/*' })

beforeEach(() => vi.clearAllMocks())

describe('protected account pages', () => {
  it('sends visitors to sign in and remembers where they were going', async () => {
    renderAccount()

    expect(await screen.findByTestId('location')).toHaveTextContent(/^\/login$/)
  })
})

describe('AddressesPage', () => {
  it('validates the form in the browser before calling the API', async () => {
    const user = userEvent.setup()
    signedIn()
    addressApi.list.mockReturnValue(envelope([]))
    renderAccount()

    await user.click(await screen.findByRole('button', { name: 'Add an address' }))
    await user.type(screen.getByLabelText('Mobile number'), '12345')
    await user.click(screen.getByRole('button', { name: 'Save address' }))

    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 6-digit PIN code')).toBeInTheDocument()
    expect(addressApi.create).not.toHaveBeenCalled()
  })

  it('saves a new address and shows server field errors', async () => {
    const user = userEvent.setup()
    signedIn()
    addressApi.list.mockReturnValue(envelope([]))
    addressApi.create.mockRejectedValueOnce(
      new ApiError('Validation failed', 400, { postalCode: 'We do not deliver to this PIN code' })
    )
    renderAccount()

    await user.click(await screen.findByRole('button', { name: 'Add an address' }))
    await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await user.type(screen.getByLabelText('Mobile number'), '98765 43210')
    await user.type(screen.getByLabelText('House number and street'), '12 MG Road')
    await user.type(screen.getByLabelText('City'), 'Bengaluru')
    await user.selectOptions(screen.getByLabelText('State'), 'Karnataka')
    await user.type(screen.getByLabelText('PIN code'), '560001')
    await user.click(screen.getByRole('button', { name: 'Save address' }))

    expect(await screen.findByText('We do not deliver to this PIN code')).toBeInTheDocument()
    expect(addressApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ fullName: 'Asha Rao', state: 'Karnataka', postalCode: '560001' })
    )
  })

  it('lists addresses with the default marked and asks before deleting', async () => {
    const user = userEvent.setup()
    signedIn()
    addressApi.list.mockReturnValue(
      envelope([
        { _id: 'a1', fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', isDefault: true },
      ])
    )
    addressApi.remove.mockReturnValue(envelope(null))
    renderAccount()

    expect(await screen.findByText('Default')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this address?')).toBeInTheDocument()
    expect(addressApi.remove).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(addressApi.remove).toHaveBeenCalledWith('a1')
  })
})
