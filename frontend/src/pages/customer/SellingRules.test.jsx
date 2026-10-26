import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { addressApi, authApi, cartApi, orderApi, settingsApi } from '../../api/endpoints'
import AdminOrderDetailPage from '../../admin/pages/OrderDetailPage'
import AdminRoute from '../../routes/AdminRoute'
import { envelope, renderWithProviders } from '../../test/render'
import { returnWindows } from '../../utils/returns'
import OrderDetailPage from './account/OrderDetailPage'
import CheckoutPage from './CheckoutPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  addressApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), setDefault: vi.fn() },
  orderApi: { quote: vi.fn(), place: vi.fn(), get: vi.fn(), list: vi.fn(), cancel: vi.fn(), hold: vi.fn(), releaseHold: vi.fn(), invoice: vi.fn(), setSerials: vi.fn(), requestReturn: vi.fn(), cancelReturn: vi.fn() },
  settingsApi: { get: vi.fn() },
  reviewApi: { mine: vi.fn() },
}))

const line = (overrides = {}) => ({
  variantId: 'v1',
  quantity: 1,
  issue: null,
  kind: 'watch',
  condition: 'new',
  product: { _id: 'p1', name: 'Titan Edge', slug: 'titan-edge' },
  color: { name: 'Black dial' },
  image: null,
  lineTotal: 1600000,
  ...overrides,
})

const quote = (items, total) => ({
  items,
  summary: { itemCount: items.length, subtotal: total, discount: 0, coupon: null, shipping: 0, tax: 0, total, hasIssues: false },
})

const addresses = [{ _id: 'a1', fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', isDefault: true }]

const SETTINGS = { codLimit: 1500000, returnDaysStrap: 7, returnDaysWatch: 7, returnHoursVintage: 48 }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
  addressApi.list.mockReturnValue(envelope(addresses))
  orderApi.releaseHold.mockReturnValue(Promise.resolve({}))
  settingsApi.get.mockReturnValue(envelope({ storeName: 'Watch Strap Co.', announcement: { isVisible: false, messages: [] }, social: {}, homepageSections: [], ...SETTINGS }))
})

afterEach(() => localStorage.clear())

describe('checkout selling rules (M11 Part 4)', () => {
  it('switches cash on delivery off above the limit and says why', async () => {
    const items = [line()]
    cartApi.get.mockReturnValue(envelope(quote(items, 1600000)))
    orderApi.quote.mockReturnValue(envelope(quote(items, 1600000)))
    renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    const cod = await screen.findByRole('radio', { name: /Cash on delivery/ })
    await waitFor(() => expect(cod).toBeDisabled())
    expect(cod.closest('label')).toHaveTextContent('Available on orders up to ₹15,000. Please pay online for this order.')
    expect(screen.getByRole('radio', { name: /Pay online/ })).toBeChecked()
    expect(screen.getByRole('button', { name: /Continue to payment · ₹16,000/ })).toBeInTheDocument()
    expect(orderApi.hold).not.toHaveBeenCalled()
  })

  it('holds a vintage piece while checking out, and says when someone else has one', async () => {
    const items = [line({ variantId: 'vin1', condition: 'vintage', product: { _id: 'p2', name: '1970s HMT Janata' }, lineTotal: 650000 }), line({ variantId: 'vin2', condition: 'vintage', product: { _id: 'p3', name: '1982 HMT Pilot' }, lineTotal: 950000 })]
    cartApi.get.mockReturnValue(envelope(quote(items, 1600000)))
    orderApi.quote.mockReturnValue(envelope(quote(items, 1600000)))
    orderApi.hold.mockReturnValue(
      envelope({ minutes: 15, holds: [{ variantId: 'vin1', productName: '1970s HMT Janata' }], reserved: [{ variantId: 'vin2', productName: '1982 HMT Pilot' }] })
    )
    const { unmount } = renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    expect(await screen.findByText(/1970s HMT Janata is held for you for 15 minutes/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('1982 HMT Pilot: another shopper is checking out with this one-of-a-kind piece')
    expect(orderApi.hold).toHaveBeenCalledWith({ items: [{ variantId: 'vin1' }, { variantId: 'vin2' }] })

    // Leaving checkout lets them go.
    unmount()
    expect(orderApi.releaseHold).toHaveBeenCalled()
  })
})

describe('return windows (M11 Part 4)', () => {
  it('opens one window per kind from delivery', () => {
    const delivered = new Date('2026-10-10T10:00:00Z')
    const order = {
      orderStatus: 'delivered',
      statusHistory: [{ status: 'delivered', at: delivered.toISOString() }],
      items: [{ kind: 'strap' }, { kind: 'watch', condition: 'new' }, { kind: 'watch', condition: 'vintage' }, { kind: 'strap', isGift: true }],
    }
    const windows = returnWindows(order, SETTINGS, new Date('2026-10-13T10:00:00Z'))
    expect(windows.map((window) => [window.key, window.length, window.open])).toEqual([
      ['strap', '7 days', true],
      ['watch', '7 days', true],
      ['vintage', '48 hours', false],
    ])
    expect(windows[2].until.toISOString()).toBe('2026-10-12T10:00:00.000Z')
    expect(returnWindows({ ...order, orderStatus: 'shipped' }, SETTINGS)).toEqual([])
    expect(returnWindows(order, { ...SETTINGS, returnDaysStrap: 0 })[0]).toMatchObject({ until: null, open: false })
  })
})

const deliveredOrder = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-261010-0001',
  orderStatus: 'delivered',
  paymentStatus: 'paid',
  paymentMethod: 'cod',
  createdAt: '2026-10-08T10:00:00Z',
  statusHistory: [{ status: 'delivered', at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() }],
  items: [
    { variantId: 'v1', productName: 'Titan Edge', productSlug: 'titan-edge', kind: 'watch', condition: 'new', quantity: 1, sku: 'TE-1', lineTotal: 1299500, serialNumbers: ['TE-0001'] },
    { variantId: 'v2', productName: 'Classic Tan', productSlug: 'classic-tan', kind: 'strap', quantity: 1, sku: 'CT', lineTotal: 99900 },
  ],
  subtotal: 1399400,
  promotionDiscount: 0,
  discount: 0,
  shippingFee: 0,
  total: 1399400,
  shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
  actions: { canPay: false, canCancel: false, canRequestReturn: true },
  // What the API says can still go back (customer item 6).
  returnable: [
    { index: 0, productName: 'Titan Edge', variantName: 'Black dial', sku: 'TE-1', kind: 'watch', condition: 'new', policy: 'watch', left: 1, until: '2026-10-20T10:00:00Z', open: true },
    { index: 1, productName: 'Classic Tan', sku: 'CT', kind: 'strap', policy: 'strap', left: 1, until: '2026-10-20T10:00:00Z', open: true },
  ],
  returns: [],
  invoice: { number: 'WSC/26-27/00001', issuedAt: '2026-10-09T10:00:00Z', ready: true },
  missingSerials: 0,
  orderUpdates: [],
  whatsappUpdates: [],
  whatsapp: { phone: null },
  ...overrides,
})

describe('order page: invoice and returns (M11 Part 4)', () => {
  it('downloads the GST invoice, shows serial numbers and offers a return in the window', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(deliveredOrder()))
    orderApi.invoice.mockReturnValue(Promise.resolve({ blob: new Blob(['%PDF']), filename: 'WSC-26-27-00001.pdf' }))
    URL.createObjectURL = vi.fn(() => 'blob:invoice')
    URL.revokeObjectURL = vi.fn()
    renderWithProviders(
      <Routes>
        <Route path="/account/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      { url: '/account/orders/o1' }
    )

    expect(await screen.findByText('Serial TE-0001')).toBeInTheDocument()
    const returns = screen.getByRole('region', { name: 'Returns' })
    expect(returns).toHaveTextContent('New watches · 7 days, unused, with tags, box and warranty card')
    expect(returns).toHaveTextContent('Straps · 7 days, unused, in their original packing')
    expect(within(returns).getByRole('button', { name: 'Request a return' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Download GST invoice \(WSC\/26-27\/00001\)/ }))
    await waitFor(() => expect(orderApi.invoice).toHaveBeenCalledWith('o1', { guestLink: false }))
    expect(URL.createObjectURL).toHaveBeenCalled()
  })

  it('asks to return chosen items with a reason, from the order page', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(deliveredOrder()))
    orderApi.requestReturn.mockResolvedValue({ success: true, data: { _id: 'r1', returnNumber: 'RR-261012-0001', status: 'requested' }, message: 'Return request RR-261012-0001 sent' })
    renderWithProviders(
      <Routes>
        <Route path="/account/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      { url: '/account/orders/o1' }
    )

    await user.click(await screen.findByRole('button', { name: 'Request a return' }))
    const dialog = await screen.findByRole('dialog', { name: 'Return items from order WS-261010-0001' })
    await user.click(within(dialog).getByRole('button', { name: 'Send return request' }))
    expect(within(dialog).getByText('Choose at least one item')).toBeInTheDocument()

    await user.click(within(dialog).getByLabelText(/Classic Tan/))
    await user.selectOptions(within(dialog).getByLabelText('Why are you returning it?'), 'does_not_fit')
    await user.type(within(dialog).getByLabelText(/Tell us more/), 'Too short for my wrist')
    await user.click(within(dialog).getByRole('button', { name: 'Send return request' }))
    await waitFor(() =>
      expect(orderApi.requestReturn).toHaveBeenCalledWith('o1', { items: [{ index: 1, quantity: 1 }], reason: 'does_not_fit', details: 'Too short for my wrist', images: undefined })
    )
    expect(await screen.findByText('Return request RR-261012-0001 sent')).toBeInTheDocument()
  })

  it('shows a request and lets the customer withdraw it while undecided', async () => {
    const user = userEvent.setup()
    const request = { _id: 'r1', returnNumber: 'RR-261012-0001', status: 'requested', reason: 'changed_mind', createdAt: '2026-10-12T10:00:00Z', items: [{ index: 1, productName: 'Classic Tan', quantity: 1 }], staffMessage: '' }
    orderApi.get.mockReturnValue(envelope(deliveredOrder({ returns: [request], returnable: [], actions: { canPay: false, canCancel: false, canRequestReturn: false } })))
    orderApi.cancelReturn.mockResolvedValue({ success: true, data: { ...request, status: 'cancelled' }, message: 'Return request RR-261012-0001 withdrawn' })
    renderWithProviders(
      <Routes>
        <Route path="/account/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      { url: '/account/orders/o1' }
    )

    const returns = await screen.findByRole('region', { name: 'Returns' })
    expect(returns).toHaveTextContent('Return RR-261012-0001')
    expect(returns).toHaveTextContent('Waiting for our team')
    expect(within(returns).queryByRole('button', { name: 'Request a return' })).not.toBeInTheDocument()
    await user.click(within(returns).getByRole('button', { name: 'Withdraw request' }))
    await waitFor(() => expect(orderApi.cancelReturn).toHaveBeenCalledWith('o1', 'r1'))
  })

  it('says when the invoice will be ready', async () => {
    orderApi.get.mockReturnValue(envelope(deliveredOrder({ orderStatus: 'pending', statusHistory: [], invoice: { number: null, issuedAt: null, ready: false } })))
    renderWithProviders(
      <Routes>
        <Route path="/account/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      { url: '/account/orders/o1' }
    )
    expect(await screen.findByText('Your GST invoice can be downloaded here once the order is confirmed and packed.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Returns' })).not.toBeInTheDocument()
  })
})

describe('admin: watch serial numbers (M11 Part 4)', () => {
  it('asks for one serial number per watch and saves them', async () => {
    const user = userEvent.setup()
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'ops', name: 'Ops', email: 'ops@watchstrap.local', role: 'operations' } }))
    const order = deliveredOrder({
      orderStatus: 'processing',
      statusHistory: [],
      missingSerials: 1,
      invoice: { number: null, issuedAt: null, ready: true },
      items: [{ variantId: 'v1', productName: 'Titan Edge', kind: 'watch', condition: 'new', quantity: 2, sku: 'TE-1', lineTotal: 2599000, unitPrice: 1299500 }],
      userId: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com' },
      actions: { canPay: false, canCancel: false, nextStatuses: ['shipped', 'cancelled'] },
      updatedAt: '2026-10-10T10:00:00Z',
    })
    orderApi.get.mockReturnValue(envelope(order))
    orderApi.setSerials.mockReturnValue(Promise.resolve({ success: true, message: 'Serial numbers saved', data: { ...order, missingSerials: 0, updatedAt: '2026-10-10T11:00:00Z' } }))
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Route>
      </Routes>,
      { url: '/admin/orders/o1' }
    )

    expect(await screen.findByText('Needed before this order can ship.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Titan Edge (1 of 2)'), 'TE-0001')
    await user.type(screen.getByLabelText('Titan Edge (2 of 2)'), 'TE-0002')
    await user.click(screen.getByRole('button', { name: 'Save serial numbers' }))
    await waitFor(() => expect(orderApi.setSerials).toHaveBeenCalledWith('o1', [{ index: 0, serialNumbers: ['TE-0001', 'TE-0002'] }]))
    expect(screen.getByRole('button', { name: 'Issue and download invoice' })).toBeInTheDocument()
  })
})
