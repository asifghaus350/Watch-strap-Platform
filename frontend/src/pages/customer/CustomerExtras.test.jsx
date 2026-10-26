import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, cartApi, orderApi, settingsApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import OrderDetailPage from './account/OrderDetailPage'
import { CartRemindersOffPage } from './CommunityPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn(), remindersOff: vi.fn() },
  orderApi: { get: vi.fn(), buyAgain: vi.fn(), creditNote: vi.fn(), cancelReturn: vi.fn(), requestReturn: vi.fn(), invoice: vi.fn() },
  settingsApi: { get: vi.fn() },
  reviewApi: { mine: vi.fn() },
  galleryApi: {},
  newsletterApi: {},
  supportApi: {},
}))

const order = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-261010-0001',
  orderStatus: 'delivered',
  paymentStatus: 'paid',
  paymentMethod: 'cod',
  createdAt: '2026-10-08T10:00:00Z',
  statusHistory: [{ status: 'delivered', at: '2026-10-09T10:00:00Z' }],
  items: [{ variantId: 'v1', productName: 'Classic Tan', productSlug: 'classic-tan', kind: 'strap', quantity: 2, sku: 'CT', lineTotal: 199800 }],
  subtotal: 199800,
  promotionDiscount: 0,
  discount: 0,
  shippingFee: 0,
  total: 199800,
  shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
  actions: { canPay: false, canCancel: false, canRequestReturn: false },
  returnable: [],
  returns: [],
  invoice: { number: null, issuedAt: null, ready: false },
  orderUpdates: [],
  whatsappUpdates: [],
  whatsapp: { phone: null },
  ...overrides,
})

const showOrder = () =>
  renderWithProviders(
    <Routes>
      <Route path="/account/orders/:id" element={<OrderDetailPage />} />
      <Route path="/cart" element={<p>Cart page</p>} />
    </Routes>,
    { url: '/account/orders/o1' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
  cartApi.get.mockReturnValue(envelope({ items: [], summary: { itemCount: 0, subtotal: 0, total: 0 } }))
  settingsApi.get.mockReturnValue(envelope({ storeName: 'Watch Strap Co.', announcement: { isVisible: false, messages: [] }, social: {}, homepageSections: [], returnDaysStrap: 7, returnDaysWatch: 7, returnHoursVintage: 48 }))
})
afterEach(() => localStorage.clear())

describe('buy again (E49)', () => {
  it('puts the order in the cart, names what was left out and opens the cart', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(order()))
    orderApi.buyAgain.mockResolvedValue({
      success: true,
      message: '2 items added to your cart',
      data: { cart: { items: [], summary: {} }, added: [{ name: 'Classic Tan', quantity: 2, short: false }], skipped: [{ name: 'Black Nylon', reason: 'Out of stock' }] },
    })
    showOrder()

    await user.click(await screen.findByRole('button', { name: 'Buy again' }))
    expect(await screen.findByText('Cart page')).toBeInTheDocument()
    expect(orderApi.buyAgain).toHaveBeenCalledWith('o1')
    expect(screen.getByText('2 items added to your cart. Not added: Black Nylon (out of stock)')).toBeInTheDocument()
  })

  it('stays on the order when nothing could be added, and is not offered while the order is on its way', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(order()))
    orderApi.buyAgain.mockResolvedValue({ success: true, message: 'Nothing from this order can be added now', data: { cart: { items: [] }, added: [], skipped: [{ name: 'Classic Tan', reason: 'Out of stock' }] } })
    const { unmount } = showOrder()
    await user.click(await screen.findByRole('button', { name: 'Buy again' }))
    expect(await screen.findByText('Nothing from this order can be added now: Classic Tan (out of stock)')).toBeInTheDocument()
    expect(screen.queryByText('Cart page')).not.toBeInTheDocument()
    unmount()

    orderApi.get.mockReturnValue(envelope(order({ orderStatus: 'shipped' })))
    showOrder()
    expect(await screen.findByText('Order WS-261010-0001')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buy again' })).not.toBeInTheDocument()
  })
})

describe('credit note on a completed return (E51)', () => {
  it('downloads it from the return card', async () => {
    const user = userEvent.setup()
    const request = { _id: 'r1', returnNumber: 'RR-261012-0001', status: 'completed', reason: 'damaged', refundAmount: 99900, createdAt: '2026-10-12T10:00:00Z', items: [{ index: 0, productName: 'Classic Tan', quantity: 1 }], creditNoteNumber: 'CN/26-27/00001' }
    orderApi.get.mockReturnValue(envelope(order({ returns: [request] })))
    orderApi.creditNote.mockResolvedValue({ blob: new Blob(['%PDF']), filename: 'CN-26-27-00001.pdf' })
    URL.createObjectURL = vi.fn(() => 'blob:note')
    URL.revokeObjectURL = vi.fn()
    showOrder()

    const returns = await screen.findByRole('region', { name: 'Returns' })
    await user.click(within(returns).getByRole('button', { name: 'Download credit note (CN/26-27/00001)' }))
    await waitFor(() => expect(orderApi.creditNote).toHaveBeenCalledWith('o1', 'r1'))
    expect(URL.createObjectURL).toHaveBeenCalled()
  })
})

describe('turning cart reminders off from the email (E50)', () => {
  it('sends the id and key from the link', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    cartApi.remindersOff.mockResolvedValue({ success: true, data: null })
    renderWithProviders(<CartRemindersOffPage />, { url: '/cart-reminders/off?u=u1&key=abc123' })

    await user.click(screen.getByRole('button', { name: 'Turn off cart reminders' }))
    expect(await screen.findByText('Cart reminder emails are off.')).toBeInTheDocument()
    expect(cartApi.remindersOff).toHaveBeenCalledWith('u1', 'abc123')
  })
})
