import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, cartApi, orderApi } from '../../../api/endpoints'
import { envelope, renderWithProviders } from '../../../test/render'
import OrderDetailPage from './OrderDetailPage'
import OrdersPage from './OrdersPage'

vi.mock('../../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  orderApi: { list: vi.fn(), get: vi.fn(), cancel: vi.fn() },
}))

const at = (hour) => `2026-09-30T${String(hour).padStart(2, '0')}:00:00.000Z`

const detail = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-260930-0001',
  createdAt: at(4),
  orderStatus: 'shipped',
  paymentStatus: 'pending',
  paymentMethod: 'cod',
  subtotal: 249900,
  discount: 20000,
  couponCode: 'FLAT200',
  shippingFee: 0,
  total: 229900,
  items: [
    {
      variantId: 'v1',
      productName: 'Heritage Leather',
      productSlug: 'heritage-leather',
      variantName: 'Tan · 20mm',
      sku: 'HFL-20-TAN',
      image: null,
      quantity: 1,
      lineTotal: 249900,
    },
  ],
  shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
  statusHistory: [
    { status: 'pending', at: at(4), note: 'Order placed' },
    { status: 'confirmed', at: at(5) },
    { status: 'processing', at: at(6) },
    { status: 'shipped', at: at(7), note: 'Shipped with Delhivery' },
  ],
  payment: { status: 'pending', transactionId: null },
  actions: { canCancel: false, canPay: false, nextStatuses: [] },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
  cartApi.get.mockReturnValue(envelope({ items: [], summary: { itemCount: 0 } }))
})

const renderDetail = (url = '/account/orders/o1') =>
  renderWithProviders(<OrderDetailPage />, { url, path: '/account/orders/:id' })

describe('OrdersPage', () => {
  it('lists orders with their status and links to each one', async () => {
    orderApi.list.mockReturnValue(
      envelope(
        [
          {
            _id: 'o1',
            orderNumber: 'WS-260930-0001',
            createdAt: at(4),
            orderStatus: 'pending',
            paymentStatus: 'failed',
            paymentMethod: 'mock',
            total: 229900,
            itemCount: 2,
            preview: [{ productName: 'Heritage Leather', image: null }],
          },
        ],
        { page: 1, limit: 10, total: 1, totalPages: 1 }
      )
    )
    renderWithProviders(<OrdersPage />, { url: '/account/orders', path: '/account/orders' })

    const link = await screen.findByRole('link', { name: /WS-260930-0001/ })
    expect(link).toHaveAttribute('href', '/account/orders/o1')
    expect(within(link).getByText('Placed')).toBeInTheDocument()
    expect(within(link).getByText('Payment failed')).toBeInTheDocument()
    expect(within(link).getByText('₹2,299')).toBeInTheDocument()
  })

  it('shows an empty state before the first order', async () => {
    orderApi.list.mockReturnValue(envelope([], { page: 1, limit: 10, total: 0, totalPages: 0 }))
    renderWithProviders(<OrdersPage />, { url: '/account/orders', path: '/account/orders' })

    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
  })
})

describe('OrderDetailPage', () => {
  it('shows the items, totals and a timeline up to the current step', async () => {
    orderApi.get.mockReturnValue(envelope(detail()))
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Order WS-260930-0001' })).toBeInTheDocument()
    expect(screen.getByText('Coupon FLAT200')).toBeInTheDocument()
    expect(screen.getByText('−₹200')).toBeInTheDocument()

    const steps = screen.getAllByRole('listitem').filter((item) => item.closest('ol'))
    expect(steps.map((step) => step.textContent)).toEqual([
      expect.stringContaining('Placed'),
      expect.stringContaining('Confirmed'),
      expect.stringContaining('Being packed'),
      expect.stringContaining('ShippedCurrent'),
      expect.stringContaining('Delivered'),
    ])
    expect(screen.getByText('Shipped with Delhivery')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('thanks the customer right after checkout', async () => {
    orderApi.get.mockReturnValue(envelope(detail({ orderStatus: 'pending', statusHistory: [{ status: 'pending', at: at(4) }] })))
    renderDetail('/account/orders/o1?placed=1')

    expect(await screen.findByText('Thank you, your order is placed')).toBeInTheDocument()
    expect(screen.getByText(/keep ₹2,299 ready for the courier/)).toBeInTheDocument()
  })

  it('asks before cancelling and shows the cancelled state', async () => {
    const user = userEvent.setup()
    const pending = detail({
      orderStatus: 'pending',
      statusHistory: [{ status: 'pending', at: at(4) }],
      actions: { canCancel: true, canPay: false, nextStatuses: [] },
    })
    orderApi.get.mockReturnValue(envelope(pending))
    orderApi.cancel.mockReturnValue(
      envelope({
        ...pending,
        orderStatus: 'cancelled',
        statusHistory: [...pending.statusHistory, { status: 'cancelled', at: at(5), note: 'Cancelled by customer: Wrong size' }],
        actions: { canCancel: false, canPay: false, nextStatuses: [] },
      })
    )
    renderDetail()

    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(orderApi.cancel).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Reason (optional)'), 'Wrong size')
    await user.click(screen.getByRole('button', { name: 'Yes, cancel order' }))

    await waitFor(() => expect(orderApi.cancel).toHaveBeenCalledWith('o1', 'Wrong size'))
    expect(await screen.findByText('Cancelled by customer: Wrong size')).toBeInTheDocument()
    expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(0)
    expect(screen.getByText('No payment taken')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('offers to pay an unpaid online order', async () => {
    orderApi.get.mockReturnValue(
      envelope(
        detail({
          orderStatus: 'pending',
          paymentMethod: 'mock',
          paymentStatus: 'failed',
          statusHistory: [{ status: 'pending', at: at(4) }],
          actions: { canCancel: true, canPay: true, nextStatuses: [] },
        })
      )
    )
    renderDetail()

    expect(await screen.findByRole('link', { name: 'Pay ₹2,299' })).toHaveAttribute('href', '/checkout/pay/o1')
    expect(screen.getByRole('alert')).toHaveTextContent('Your last payment attempt failed')
  })
})
