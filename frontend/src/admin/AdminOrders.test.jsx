import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { authApi, orderApi, settingsApi } from '../api/endpoints'
import { DEFAULT_SETTINGS } from '../config/site'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import OrderDetailPage from './pages/OrderDetailPage'
import OrdersPage from './pages/OrdersPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  orderApi: { list: vi.fn(), get: vi.fn(), setStatus: vi.fn(), setShipment: vi.fn(), bookCourier: vi.fn() },
  settingsApi: { get: vi.fn() },
}))

const ADMIN = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/orders" element={<OrdersPage />} />
        <Route path="admin/orders/:id" element={<OrderDetailPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

const counts = { pending: 3, confirmed: 2, processing: 1, shipped: 0, delivered: 5, cancelled: 1, returned: 0 }

const listRow = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-260930-0007',
  createdAt: '2026-09-30T08:00:00.000Z',
  orderStatus: 'pending',
  paymentStatus: 'pending',
  paymentMethod: 'cod',
  total: 209700,
  itemCount: 2,
  preview: [],
  customer: { _id: 'u1', name: 'Rahul Mehta', email: 'rahul@example.com' },
  ...overrides,
})

const at = (hour) => `2026-09-30T${String(hour).padStart(2, '0')}:00:00.000Z`

const detail = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-260930-0007',
  createdAt: at(4),
  orderStatus: 'pending',
  paymentStatus: 'pending',
  paymentMethod: 'cod',
  subtotal: 199800,
  discount: 0,
  shippingFee: 9900,
  total: 209700,
  couponCode: null,
  notes: 'Call before delivery',
  userId: { _id: 'u1', name: 'Rahul Mehta', email: 'rahul@example.com' },
  customerOrderCount: 3,
  items: [
    {
      variantId: 'v1',
      productName: 'Heritage Leather',
      variantName: 'Tan · 20mm',
      sku: 'HFL-20-TAN',
      image: null,
      quantity: 2,
      unitPrice: 99900,
      lineTotal: 199800,
      attributes: { material: 'Full-Grain Leather' },
    },
  ],
  shippingAddress: { fullName: 'Rahul Mehta', phone: '9820012345', addressLine1: 'B-702 Sea Breeze', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050' },
  statusHistory: [{ status: 'pending', at: at(4), note: 'Order placed', by: { name: 'Rahul Mehta', role: 'customer' } }],
  payment: { status: 'pending', amount: 209700, transactionId: null },
  actions: { nextStatuses: ['confirmed', 'cancelled'], canCancel: true, canPay: false },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ADMIN }))
})

describe('admin orders list', () => {
  beforeEach(() => {
    orderApi.list.mockReturnValue(
      envelope([listRow(), listRow({ _id: 'o2', orderNumber: 'WS-260930-0006', paymentMethod: 'mock', paymentStatus: 'failed' })], {
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
        statusCounts: counts,
      })
    )
  })

  it('lists orders with customer, payment and status, and counts per status tab', async () => {
    renderAdmin('/admin/orders')

    await screen.findByRole('link', { name: 'WS-260930-0007' })
    const rows = within(screen.getByRole('table', { name: 'Orders' })).getAllByRole('row')
    expect(within(rows[1]).getByRole('link', { name: 'WS-260930-0007' })).toHaveAttribute('href', '/admin/orders/o1')
    expect(within(rows[1]).getByText('rahul@example.com')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Payment failed')).toBeInTheDocument()

    expect(screen.getByRole('tab', { name: /^All\s*12$/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /^Delivered\s*5$/ })).toBeInTheDocument()
  })

  it('filters from the URL (dashboard links) and from the tabs, search and selects', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/orders?status=pending&paymentMethod=cod')

    expect(await screen.findByRole('tab', { name: /^Placed\s*3$/ })).toHaveAttribute('aria-selected', 'true')
    expect(orderApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'pending', paymentMethod: 'cod', page: 1 }))

    await user.click(screen.getByRole('tab', { name: /^Confirmed\s*2$/ }))
    await waitFor(() => expect(orderApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'confirmed' })))

    await user.type(screen.getByRole('searchbox', { name: 'Search orders' }), 'rahul')
    await waitFor(() => expect(orderApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'rahul' })))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'total_desc')
    await waitFor(() => expect(orderApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'total_desc' })))
    expect(screen.getByTestId('location')).toHaveTextContent('status=confirmed')
    expect(screen.getByTestId('location')).toHaveTextContent('search=rahul')
  })

  it('opens an order when its row is clicked', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(detail()))
    renderAdmin('/admin/orders')

    await screen.findByRole('link', { name: 'WS-260930-0007' })
    const firstRow = within(screen.getByRole('table', { name: 'Orders' })).getAllByRole('row')[1]
    await user.click(within(firstRow).getByText('Rahul Mehta'))

    expect(screen.getByTestId('location')).toHaveTextContent('/admin/orders/o1')
  })
})

describe('admin order detail', () => {
  it('shows the customer, address, note, items and who changed what', async () => {
    orderApi.get.mockReturnValue(envelope(detail()))
    renderAdmin('/admin/orders/o1')

    expect(await screen.findByRole('heading', { name: /WS-260930-0007/ })).toBeInTheDocument()
    expect(screen.getByText('3 orders in total')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+91 9820012345' })).toHaveAttribute('href', 'tel:+919820012345')
    expect(screen.getByText(/Call before delivery/)).toBeInTheDocument()
    expect(screen.getByText('2 × ₹999')).toBeInTheDocument()
    expect(screen.getByText(/· Rahul Mehta$/)).toBeInTheDocument()
  })

  it('counts sold units without the free gift and lists the gift last', async () => {
    const gift = { variantId: 'v9', productName: 'Petite Nylon Loop', variantName: 'Black · 16mm', sku: 'PNL-16-BLACK', image: null, quantity: 1, unitPrice: 0, lineTotal: 0, isGift: true, attributes: {} }
    orderApi.get.mockReturnValue(envelope(detail({ items: [gift, ...detail().items] })))
    renderAdmin('/admin/orders/o1')

    expect(await screen.findByRole('heading', { name: 'Items (2 units + free gift)' })).toBeInTheDocument()
    const names = screen.getAllByText(/Heritage Leather|Petite Nylon Loop/).map((node) => node.textContent)
    expect(names[0]).toMatch(/Heritage Leather/)
    expect(names.at(-1)).toMatch(/Petite Nylon Loop/)
  })

  it('moves the order to its next step with a note', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(detail()))
    orderApi.setStatus.mockResolvedValue({
      message: 'Order WS-260930-0007 is now confirmed',
      data: detail({
        orderStatus: 'confirmed',
        statusHistory: [
          ...detail().statusHistory,
          { status: 'confirmed', at: at(5), note: 'Called the customer', by: { name: 'Store Admin', role: 'admin' } },
        ],
        actions: { nextStatuses: ['processing', 'cancelled'], canCancel: true, canPay: false },
      }),
    })
    renderAdmin('/admin/orders/o1')

    await user.type(await screen.findByLabelText('Note (optional)'), 'Called the customer')
    await user.click(screen.getByRole('button', { name: 'Confirm order' }))

    await waitFor(() => expect(orderApi.setStatus).toHaveBeenCalledWith('o1', 'confirmed', 'Called the customer'))
    expect(await screen.findByRole('button', { name: 'Start packing' })).toBeInTheDocument()
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('')
    expect(screen.getByText(/· Store Admin \(staff\)$/)).toBeInTheDocument()
    expect(screen.getByText('Order WS-260930-0007 is now confirmed')).toBeInTheDocument()
  })

  it('shows why a step failed', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(detail()))
    orderApi.setStatus.mockRejectedValue(new ApiError('This order was just updated by someone else. Refresh and try again.', 409))
    renderAdmin('/admin/orders/o1')

    await user.click(await screen.findByRole('button', { name: 'Confirm order' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('just updated by someone else')
  })

  it('waits for payment on an unpaid online order instead of offering to confirm it', async () => {
    orderApi.get.mockReturnValue(
      envelope(detail({ paymentMethod: 'mock', actions: { nextStatuses: ['cancelled'], canCancel: true, canPay: false } }))
    )
    renderAdmin('/admin/orders/o1')

    expect(await screen.findByText(/Waiting for the customer's online payment/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm order' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument()
  })

  it('asks before cancelling, with a reason, and explains the refund', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(detail({ paymentStatus: 'paid', paymentMethod: 'mock', orderStatus: 'confirmed', actions: { nextStatuses: ['processing', 'cancelled'] } })))
    orderApi.setStatus.mockResolvedValue({
      message: 'Order WS-260930-0007 is now cancelled',
      data: detail({ orderStatus: 'cancelled', paymentStatus: 'refunded', actions: { nextStatuses: [] } }),
    })
    renderAdmin('/admin/orders/o1')

    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel order WS-260930-0007?' })
    expect(dialog).toHaveTextContent('₹2,097 is marked refunded')
    await user.type(within(dialog).getByLabelText('Reason'), 'Out of stock at the warehouse')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))

    await waitFor(() => expect(orderApi.setStatus).toHaveBeenCalledWith('o1', 'cancelled', 'Out of stock at the warehouse'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/Nothing left to do/)).toBeInTheDocument()
  })

  it('offers a return once the order is delivered', async () => {
    orderApi.get.mockReturnValue(envelope(detail({ orderStatus: 'delivered', paymentStatus: 'paid', actions: { nextStatuses: ['returned'] } })))
    renderAdmin('/admin/orders/o1')

    expect(await screen.findByRole('button', { name: 'Mark as returned' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('ships with the courier and tracking number (D43)', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(detail({ orderStatus: 'processing', actions: { nextStatuses: ['shipped', 'cancelled'], canCancel: true } })))
    orderApi.setStatus.mockResolvedValue({
      message: 'Order WS-260930-0007 is now shipped',
      data: detail({ orderStatus: 'shipped', shipment: { provider: 'manual', courier: 'Delhivery', awb: 'DL12345678', trackingUrl: null }, actions: { nextStatuses: ['delivered'] } }),
    })
    renderAdmin('/admin/orders/o1')

    await user.type(await screen.findByLabelText('Courier'), 'Delhivery')
    await user.type(screen.getByLabelText('Tracking number (AWB)'), 'DL12345678')
    await user.click(screen.getByRole('button', { name: 'Mark as shipped' }))

    await waitFor(() =>
      expect(orderApi.setStatus).toHaveBeenCalledWith('o1', 'shipped', undefined, { courier: 'Delhivery', awb: 'DL12345678', trackingUrl: '' })
    )
    const parcel = await screen.findByRole('heading', { name: 'Parcel' })
    expect(parcel.parentElement.parentElement).toHaveTextContent('DL12345678')
  })

  it('books the parcel with Shiprocket when the store has it', async () => {
    const user = userEvent.setup()
    settingsApi.get.mockReturnValue(envelope({ ...DEFAULT_SETTINGS, features: { whatsappUpdates: true, courierBooking: true } }))
    orderApi.get.mockReturnValue(envelope(detail({ orderStatus: 'confirmed', actions: { nextStatuses: ['processing', 'cancelled'], canCancel: true } })))
    orderApi.bookCourier.mockResolvedValue({
      message: 'Booked with Delhivery Surface, tracking number 141123221084922',
      data: detail({
        orderStatus: 'confirmed',
        shipment: { provider: 'shiprocket', courier: 'Delhivery Surface', awb: '141123221084922', trackingUrl: 'https://shiprocket.co/tracking/141123221084922' },
        actions: { nextStatuses: ['processing', 'cancelled'], canCancel: true },
      }),
    })
    renderAdmin('/admin/orders/o1')

    await user.click(await screen.findByRole('button', { name: 'Book with Shiprocket' }))

    expect(orderApi.bookCourier).toHaveBeenCalledWith('o1')
    expect(await screen.findByText('Booked with Delhivery Surface, tracking number 141123221084922')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open tracking/ })).toHaveAttribute('href', 'https://shiprocket.co/tracking/141123221084922')
    expect(screen.queryByRole('button', { name: 'Book with Shiprocket' })).not.toBeInTheDocument()
  })
})
