import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminReturnsApi, authApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'
import { envelope, renderWithProviders } from '../test/render'
import { ReturnDetailPage, ReturnsPage } from './pages/ReturnsPages'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminReturnsApi: { list: vi.fn(), get: vi.fn(), approve: vi.fn(), reject: vi.fn(), complete: vi.fn() },
}))

const request = (overrides = {}) => ({
  _id: 'r1',
  returnNumber: 'RR-261012-0001',
  orderNumber: 'WS-261010-0001',
  status: 'requested',
  reason: 'damaged',
  details: 'The buckle came bent',
  images: [],
  createdAt: '2026-10-12T10:00:00Z',
  items: [{ index: 0, productName: 'Classic Tan', sku: 'CT-TAN', quantity: 1 }],
  history: [{ status: 'requested', at: '2026-10-12T10:00:00Z', by: { name: 'Asha Rao' } }],
  customer: { name: 'Asha Rao', email: 'asha@example.com' },
  order: { _id: 'o1', orderNumber: 'WS-261010-0001', paymentMethod: 'cod', paymentStatus: 'paid', total: 349700, refundedAmount: 0, shippingAddress: { phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', postalCode: '560001' } },
  completion: { wholeOrder: false, refund: 99900, maxRefund: 349700, byRazorpay: false },
  ...overrides,
})

// Staff screens wait for the signed-in user, as AdminApp does.
function SignedIn({ children }) {
  const { user } = useAuth()
  return user ? children : null
}

const signIn = (role) => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { _id: 's1', name: 'Staff', email: 'staff@watchstrap.local', role } }))
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => localStorage.clear())

describe('admin returns (customer item 6)', () => {
  it('lists requests with a tab per status', async () => {
    signIn('admin')
    adminReturnsApi.list.mockReturnValue(
      envelope(
        [{ _id: 'r1', returnNumber: 'RR-261012-0001', orderNumber: 'WS-261010-0001', status: 'requested', reason: 'damaged', units: 1, preview: [{ productName: 'Classic Tan' }], customer: { name: 'Asha Rao', email: 'asha@example.com' }, refundAmount: null, createdAt: '2026-10-12T10:00:00Z' }],
        { page: 1, limit: 20, total: 1, totalPages: 1, statusCounts: { requested: 1, approved: 0, completed: 3, rejected: 0, cancelled: 0 } }
      )
    )
    renderWithProviders(<ReturnsPage />, { url: '/admin/returns?status=requested' })

    expect(await screen.findByRole('link', { name: 'RR-261012-0001' })).toHaveAttribute('href', '/admin/returns/r1')
    const table = screen.getByRole('table', { name: 'Return requests' })
    expect(within(table).getByText('1 unit · Arrived damaged')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /To decide/ })).toHaveAttribute('aria-selected', 'true')
    expect(adminReturnsApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'requested' }))
  })

  it('approves with a message, then completes with the refund in rupees', async () => {
    const user = userEvent.setup()
    signIn('operations')
    adminReturnsApi.get.mockReturnValue(envelope(request()))
    adminReturnsApi.approve.mockResolvedValue({ success: true, data: request({ status: 'approved' }), message: 'Return RR-261012-0001 approved' })
    adminReturnsApi.complete.mockResolvedValue({ success: true, data: request({ status: 'completed', refundAmount: 50000 }), message: 'Return RR-261012-0001 completed' })
    renderWithProviders(
      <SignedIn>
        <ReturnDetailPage />
      </SignedIn>,
      { url: '/admin/returns/r1', path: '/admin/returns/:id' }
    )

    expect(await screen.findByText('“The buckle came bent”')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Message to the customer'), 'Our courier picks it up on Monday.')
    await user.click(screen.getByRole('button', { name: 'Approve return' }))
    await waitFor(() => expect(adminReturnsApi.approve).toHaveBeenCalledWith('r1', 'Our courier picks it up on Monday.'))

    const refund = await screen.findByLabelText('Refund (₹)')
    expect(refund).toHaveValue(999)
    await user.clear(refund)
    await user.type(refund, '500')
    await user.click(screen.getByRole('button', { name: 'Parcel received: complete return' }))
    // Nothing happens until the team confirms the parcel is back.
    const dialog = await screen.findByRole('dialog', { name: 'Has the parcel arrived?' })
    expect(dialog).toHaveTextContent('refunds ₹500')
    expect(adminReturnsApi.complete).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Yes, complete the return' }))
    await waitFor(() => expect(adminReturnsApi.complete).toHaveBeenCalledWith('r1', { refundAmount: 50000 }))
    expect(await screen.findByText(/Refund ₹500/)).toBeInTheDocument()
  })

  it('lets support decide but leaves completing to operations', async () => {
    signIn('support')
    adminReturnsApi.get.mockReturnValue(envelope(request({ status: 'approved' })))
    renderWithProviders(
      <SignedIn>
        <ReturnDetailPage />
      </SignedIn>,
      { url: '/admin/returns/r1', path: '/admin/returns/:id' }
    )
    expect(await screen.findByText('Operations staff complete a return once the parcel is back.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Parcel received: complete return' })).not.toBeInTheDocument()
  })
})
