import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminUserApi, authApi, orderApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'
import { envelope, renderWithProviders } from '../test/render'
import CustomerDetailPage from './pages/CustomerDetailPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  orderApi: { list: vi.fn() },
  adminUserApi: { get: vi.fn(), close: vi.fn(), setStatus: vi.fn() },
}))

const customer = (overrides = {}) => ({ _id: 'c1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', isActive: true, createdAt: '2026-10-01T10:00:00Z', orderCount: 2, totalSpent: 199800, ...overrides })

function SignedIn({ children }) {
  const { user } = useAuth()
  return user ? children : null
}

const show = () =>
  renderWithProviders(
    <SignedIn>
      <CustomerDetailPage />
    </SignedIn>,
    { url: '/admin/customers/c1', path: '/admin/customers/:id' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  orderApi.list.mockReturnValue(envelope([], { page: 1, limit: 10, total: 0, totalPages: 0 }))
})
afterEach(() => localStorage.clear())

describe('closing a customer account from the admin (on request)', () => {
  it('asks first, then shows the account as closed', async () => {
    const user = userEvent.setup()
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'a1', name: 'Owner', email: 'admin@watchstrap.local', role: 'admin' } }))
    adminUserApi.get
      .mockReturnValueOnce(envelope({ user: customer() }))
      .mockReturnValue(envelope({ user: customer({ name: 'Former customer', email: undefined, isActive: false, deletedAt: '2026-10-27T10:00:00Z' }) }))
    adminUserApi.close.mockResolvedValue({ success: true, data: { keptOrders: 2, closedName: 'Asha Rao' }, message: 'The account of Asha Rao is closed' })
    show()

    await user.click(await screen.findByRole('button', { name: 'Close account' }))
    const dialog = screen.getByRole('dialog', { name: 'Close the account of Asha Rao?' })
    expect(dialog).toHaveTextContent('Only when the customer asked for it.')
    await user.click(within(dialog).getByRole('button', { name: 'Close account' }))
    await waitFor(() => expect(adminUserApi.close).toHaveBeenCalledWith('c1'))
    expect(await screen.findByText('Closed 27 Oct 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close account' })).not.toBeInTheDocument()
  })

  it('is not offered for staff accounts or to support staff', async () => {
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'a1', name: 'Owner', email: 'admin@watchstrap.local', role: 'admin' } }))
    adminUserApi.get.mockReturnValue(envelope({ user: customer({ role: 'operations' }) }))
    const { unmount } = show()
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close account' })).not.toBeInTheDocument()
    unmount()

    authApi.profile.mockReturnValue(envelope({ user: { _id: 's1', name: 'Support', email: 'support@watchstrap.local', role: 'support' } }))
    adminUserApi.get.mockReturnValue(envelope({ user: customer() }))
    show()
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close account' })).not.toBeInTheDocument()
  })
})
