import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { addressApi, authApi, cartApi, orderApi, settingsApi } from '../../api/endpoints'
import AdminOrderDetailPage from '../../admin/pages/OrderDetailPage'
import WhatsAppUpdates from '../../components/account/WhatsAppUpdates'
import AdminRoute from '../../routes/AdminRoute'
import ProtectedRoute from '../../routes/ProtectedRoute'
import { envelope, renderWithProviders } from '../../test/render'
import ProfilePage from './account/ProfilePage'
import CheckoutPage from './CheckoutPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn(), updateProfile: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  addressApi: { list: vi.fn() },
  orderApi: { quote: vi.fn(), place: vi.fn(), get: vi.fn(), setWhatsApp: vi.fn(), resendUpdate: vi.fn() },
  settingsApi: { get: vi.fn() },
}))

const user = (overrides = {}) => ({ _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', whatsappUpdates: true, ...overrides })

const cart = {
  items: [{ variantId: 'v1', quantity: 1, issue: null, product: { _id: 'p1', name: 'Heritage Leather', slug: 'heritage' }, lineTotal: 249900 }],
  summary: { itemCount: 1, subtotal: 249900, discount: 0, coupon: null, shipping: 0, tax: 0, total: 249900, hasIssues: false },
}

const order = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-261013-0001',
  orderStatus: 'shipped',
  paymentMethod: 'cod',
  paymentStatus: 'pending',
  items: [],
  subtotal: 249900,
  shippingFee: 0,
  total: 249900,
  statusHistory: [],
  shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
  whatsapp: { phone: '9876543210' },
  whatsappUpdates: [
    { _id: 'n1', event: 'placed', status: 'sent', sentAt: '2026-10-12T05:00:00Z', attempts: 1 },
    { _id: 'n2', event: 'shipped', status: 'failed', createdAt: '2026-10-13T05:00:00Z', attempts: 1, error: '(#131026) Message undeliverable' },
  ],
  actions: { canPay: false, canCancel: false, nextStatuses: ['delivered'] },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: user() }))
  settingsApi.get.mockReturnValue(envelope({ storeName: 'Watch Strap Co.', features: { whatsappUpdates: true } }))
})

describe('WhatsApp updates', () => {
  it('pre-ticks the checkout box from the last choice and sends what the customer picked', async () => {
    const userEvents = userEvent.setup()
    cartApi.get.mockReturnValue(envelope(cart))
    orderApi.quote.mockReturnValue(envelope(cart))
    addressApi.list.mockReturnValue(envelope([{ _id: 'a1', fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', isDefault: true }]))
    orderApi.place.mockReturnValue(envelope(order({ orderStatus: 'pending' })))
    renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    const box = await screen.findByRole('checkbox', { name: /Send order updates on WhatsApp/ })
    expect(box).toBeChecked()
    expect(screen.getByText(/to \+91 98765 43210/)).toBeInTheDocument()

    await userEvents.click(box)
    await userEvents.click(screen.getByRole('button', { name: /Place order/ }))
    await waitFor(() => expect(orderApi.place).toHaveBeenCalled())
    expect(orderApi.place.mock.calls[0][0]).toMatchObject({ addressId: 'a1', whatsappUpdates: false })
  })

  it('does not offer updates when the store has not set WhatsApp up', async () => {
    settingsApi.get.mockReturnValue(envelope({ storeName: 'Watch Strap Co.', features: { whatsappUpdates: false } }))
    cartApi.get.mockReturnValue(envelope(cart))
    orderApi.quote.mockReturnValue(envelope(cart))
    addressApi.list.mockReturnValue(envelope([]))
    renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    await screen.findByText('Delivery instructions (optional)')
    expect(screen.queryByRole('checkbox', { name: /WhatsApp/ })).not.toBeInTheDocument()
  })

  it('shows the customer what was sent and lets them stop the updates', async () => {
    const userEvents = userEvent.setup()
    orderApi.setWhatsApp.mockReturnValue(Promise.resolve({ success: true, message: 'WhatsApp updates turned off', data: order({ whatsapp: { phone: null } }) }))
    renderWithProviders(<WhatsAppUpdates order={order()} />)

    expect(await screen.findByText('Sending to +91 98765 43210.')).toBeInTheDocument()
    const sent = screen.getByRole('list', { name: 'Updates sent' })
    expect(within(sent).getAllByRole('listitem')).toHaveLength(1)
    expect(sent).toHaveTextContent('Order placed')

    await userEvents.click(screen.getByRole('button', { name: 'Stop updates' }))
    expect(orderApi.setWhatsApp).toHaveBeenCalledWith('o1', false)
    expect(await screen.findByText('WhatsApp updates turned off')).toBeInTheDocument()
  })

  it('shows admins each update with its error, and sends a failed one again', async () => {
    const userEvents = userEvent.setup()
    authApi.profile.mockReturnValue(envelope({ user: user({ role: 'admin' }) }))
    orderApi.get.mockReturnValue(envelope(order()))
    orderApi.resendUpdate.mockReturnValue(
      Promise.resolve({
        success: true,
        message: 'Update sent again',
        data: order({ whatsappUpdates: [order().whatsappUpdates[0], { ...order().whatsappUpdates[1], status: 'sent', attempts: 2, error: null }] }),
      })
    )
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Route>
      </Routes>,
      { url: '/admin/orders/o1', path: '*' }
    )

    expect(await screen.findByText('(#131026) Message undeliverable')).toBeInTheDocument()
    expect(screen.getByText('Not delivered')).toBeInTheDocument()
    await userEvents.click(screen.getByRole('button', { name: 'Send again Shipped by WhatsApp' }))
    expect(orderApi.resendUpdate).toHaveBeenCalledWith('o1', 'whatsapp', 'shipped')
    expect(await screen.findByText('Update sent again')).toBeInTheDocument()
    expect(screen.queryByText('(#131026) Message undeliverable')).not.toBeInTheDocument()
    expect(screen.getByText(/2 tries/)).toBeInTheDocument()
  })

  it('keeps the preference in the profile', async () => {
    const userEvents = userEvent.setup()
    authApi.profile.mockReturnValue(envelope({ user: user({ whatsappUpdates: false }) }))
    authApi.updateProfile.mockReturnValue(envelope({ user: user({ whatsappUpdates: true }) }))
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="account/profile" element={<ProfilePage />} />
        </Route>
      </Routes>,
      { url: '/account/profile', path: '*' }
    )

    const box = await screen.findByRole('checkbox', { name: 'Send me WhatsApp updates for new orders' })
    expect(box).not.toBeChecked()
    await userEvents.click(box)
    expect(authApi.updateProfile).toHaveBeenCalledWith({ whatsappUpdates: true })
    await waitFor(() => expect(box).toBeChecked())
  })
})
