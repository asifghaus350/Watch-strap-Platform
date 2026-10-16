import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, cartApi, orderApi, paymentApi } from '../../api/endpoints'
import ClaimedOrdersNotice from '../../components/account/ClaimedOrdersNotice'
import { LoginPage } from './AuthPages'
import { envelope, renderWithProviders } from '../../test/render'
import { guestOrderHeaders, readGuestOrders, rememberGuestOrder } from '../../utils/guestOrders'
import CartPage from './CartPage'
import CheckoutPage from './CheckoutPage'
import MockPaymentPage from './MockPaymentPage'
import { GuestOrderPage, TrackOrderPage } from './TrackOrderPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn(), login: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  addressApi: { list: vi.fn() },
  orderApi: { quote: vi.fn(), guestQuote: vi.fn(), placeGuest: vi.fn(), track: vi.fn(), get: vi.fn(), cancel: vi.fn() },
  paymentApi: { create: vi.fn(), verify: vi.fn() },
}))

const line = {
  variantId: 'v1',
  quantity: 2,
  maxQuantity: 10,
  issue: null,
  product: { _id: 'p1', name: 'Heritage Leather', slug: 'heritage-leather' },
  color: { name: 'Tan' },
  size: '20mm',
  image: null,
  unitPrice: 124950,
  lineTotal: 249900,
}
const priced = {
  items: [line],
  summary: { itemCount: 2, subtotal: 249900, discount: 0, coupon: null, shipping: 0, tax: 0, total: 249900, hasIssues: false, amountToFreeShipping: 0 },
}

const placedOrder = (overrides = {}) => ({
  _id: 'o9',
  orderNumber: 'WS-261015-0042',
  createdAt: '2026-10-15T06:30:00.000Z',
  paymentMethod: 'cod',
  paymentStatus: 'pending',
  orderStatus: 'pending',
  items: [{ variantId: 'v1', productName: 'Heritage Leather', productSlug: 'heritage-leather', variantName: 'Tan · 20mm', sku: 'HL-TAN-20', quantity: 2, lineTotal: 249900 }],
  subtotal: 249900,
  discount: 0,
  promotionDiscount: 0,
  shippingFee: 0,
  tax: 0,
  total: 249900,
  shippingAddress: { fullName: 'Meera Iyer', phone: '9845012345', addressLine1: '4 Lake View Road', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600017' },
  statusHistory: [{ status: 'pending', at: '2026-10-15T06:30:00.000Z', note: 'Order placed' }],
  whatsappUpdates: [],
  actions: { canPay: false, canCancel: true, nextStatuses: [] },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 2 }]))
  cartApi.preview.mockReturnValue(envelope(priced))
  orderApi.guestQuote.mockReturnValue(envelope(priced))
})

const fillDetails = async (user) => {
  await user.type(await screen.findByLabelText('Email'), 'meera@example.com')
  await user.type(screen.getByLabelText('Full name'), 'Meera Iyer')
  await user.type(screen.getByLabelText('Mobile number'), '98450 12345')
  await user.type(screen.getByLabelText('House number and street'), '4 Lake View Road')
  await user.type(screen.getByLabelText('City'), 'Chennai')
  await user.selectOptions(screen.getByLabelText('State'), 'Tamil Nadu')
  await user.type(screen.getByLabelText('PIN code'), '600017')
}

describe('guest checkout (D44)', () => {
  it('offers guest checkout from the cart', async () => {
    renderWithProviders(<CartPage />)
    expect(await screen.findByRole('link', { name: 'Check out as a guest' })).toHaveAttribute('href', '/checkout')
    expect(screen.getByRole('link', { name: 'Sign in to check out' })).toBeInTheDocument()
  })

  it('places a cash-on-delivery order without an account and keeps its link', async () => {
    const user = userEvent.setup()
    orderApi.placeGuest.mockReturnValue(envelope({ order: placedOrder(), guestToken: 'guest-jwt' }))
    renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    expect(await screen.findByText(/You are checking out as a guest/)).toBeInTheDocument()
    expect(orderApi.guestQuote).toHaveBeenCalledWith({ items: [{ variantId: 'v1', quantity: 2 }], couponCode: undefined })
    await fillDetails(user)
    await user.click(screen.getByRole('button', { name: 'Place order · ₹2,499' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/order/o9?placed=1'))
    const [body, key] = orderApi.placeGuest.mock.calls[0]
    expect(body).toMatchObject({
      email: 'meera@example.com',
      fullName: 'Meera Iyer',
      phone: '98450 12345',
      addressLine1: '4 Lake View Road',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600017',
      items: [{ variantId: 'v1', quantity: 2 }],
      paymentMethod: 'cod',
    })
    expect(body.isDefault).toBeUndefined()
    expect(key).toMatch(/^[A-Za-z0-9_-]{8,}$/)
    expect(readGuestOrders()).toEqual([expect.objectContaining({ id: 'o9', orderNumber: 'WS-261015-0042', token: 'guest-jwt' })])
    expect(localStorage.getItem('ws_guest_cart')).toBeNull()
    expect(guestOrderHeaders('o9')).toEqual({ Authorization: 'Bearer guest-jwt' })
  })

  it('asks for a valid email and address before placing the order', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

    await user.type(await screen.findByLabelText('Email'), 'meera@')
    await user.click(screen.getByRole('button', { name: 'Place order · ₹2,499' }))

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Enter the full name')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Check your contact and delivery details above')
    expect(orderApi.placeGuest).not.toHaveBeenCalled()
  })

  it('pays a guest order online with its link and returns to the order', async () => {
    const user = userEvent.setup()
    rememberGuestOrder({ id: 'o9', orderNumber: 'WS-261015-0042', token: 'guest-jwt' })
    orderApi.get.mockReturnValue(envelope(placedOrder({ paymentMethod: 'mock', actions: { canPay: true, canCancel: true } })))
    paymentApi.create.mockReturnValue(envelope({ paymentId: 'pay1', providerOrderId: 'mockpay_order_1' }))
    paymentApi.verify.mockReturnValue(envelope({ payment: { status: 'paid' } }))
    renderWithProviders(<MockPaymentPage />, { url: '/checkout/pay/o9', path: '/checkout/pay/:orderId' })

    await user.click(await screen.findByRole('button', { name: 'Pay ₹2,499' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/order/o9?placed=1'))
    expect(orderApi.get).toHaveBeenCalledWith('o9', { guestLink: true })
    expect(paymentApi.verify).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'success' }), 'o9')
  })

  it('shows the guest order with the thank-you note, and no reviews', async () => {
    rememberGuestOrder({ id: 'o9', orderNumber: 'WS-261015-0042', token: 'guest-jwt' })
    orderApi.get.mockReturnValue(envelope(placedOrder({ orderStatus: 'delivered' })))
    renderWithProviders(<GuestOrderPage />, { url: '/order/o9?placed=1', path: '/order/:id' })

    expect(await screen.findByText('Thank you, your order is placed')).toBeInTheDocument()
    expect(screen.getByText(/Keep your order number/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Track an order' })).toHaveAttribute('href', '/track-order')
    expect(screen.queryByRole('button', { name: 'Write a review' })).not.toBeInTheDocument()
  })

  it('sends a visitor without the link to Track order', async () => {
    renderWithProviders(<GuestOrderPage />, { url: '/order/o9', path: '/order/:id' })
    expect(screen.getByText('This order opens in the browser it was placed in')).toBeInTheDocument()
    expect(orderApi.get).not.toHaveBeenCalled()
  })
})

describe('track order (D44)', () => {
  it('finds an order by its number and the email used', async () => {
    const user = userEvent.setup()
    orderApi.track.mockReturnValue(
      envelope({
        ...placedOrder({ orderStatus: 'shipped' }),
        shippingAddress: { city: 'Chennai', state: 'Tamil Nadu', postalCode: '600017' },
        shipment: { courier: 'Delhivery', awb: 'DL12345678', trackingUrl: 'https://www.delhivery.com/track/package/DL12345678', lastStatus: 'IN TRANSIT' },
        isGuestOrder: true,
      })
    )
    renderWithProviders(<TrackOrderPage />, { url: '/track-order', path: '/track-order' })

    await user.type(screen.getByLabelText('Order number'), 'ws2610150042')
    await user.type(screen.getByLabelText('Email or mobile number'), 'meera@example.com')
    await user.click(screen.getByRole('button', { name: 'Track' }))

    expect(await screen.findByRole('heading', { name: 'Order WS-261015-0042' })).toBeInTheDocument()
    expect(orderApi.track).toHaveBeenCalledWith({ orderNumber: 'WS-261015-0042', contact: 'meera@example.com' })
    expect(screen.getByText(/delivering to Chennai, Tamil Nadu/)).toBeInTheDocument()
    expect(screen.getByText('Shipped', { selector: 'span' })).toBeInTheDocument()
    // The parcel (D43).
    expect(screen.getByText('Delhivery, tracking number DL12345678 · latest: in transit')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Track your parcel' })).toHaveAttribute('href', 'https://www.delhivery.com/track/package/DL12345678')
  })

  it('checks the fields and shows a not-found answer', async () => {
    const user = userEvent.setup()
    orderApi.track.mockRejectedValue(new ApiError('We could not find an order with that number and email or mobile number', 404))
    renderWithProviders(<TrackOrderPage />, { url: '/track-order', path: '/track-order' })

    await user.click(screen.getByRole('button', { name: 'Track' }))
    expect(screen.getByText('Order numbers look like WS-261015-0042')).toBeInTheDocument()
    expect(orderApi.track).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Order number'), 'WS-261015-0042')
    await user.type(screen.getByLabelText('Email or mobile number'), '9845012345')
    await user.click(screen.getByRole('button', { name: 'Track' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not find an order')
  })

  it('fills in the latest order placed in this browser', () => {
    rememberGuestOrder({ id: 'o9', orderNumber: 'WS-261015-0042', token: 'guest-jwt' })
    renderWithProviders(<TrackOrderPage />, { url: '/track-order', path: '/track-order' })
    expect(screen.getByLabelText('Order number')).toHaveValue('WS-261015-0042')
  })
})

describe('guest orders in the account (D44)', () => {
  it('says so when signing in moved guest orders into the account', async () => {
    const user = userEvent.setup()
    cartApi.merge.mockReturnValue(envelope(priced))
    authApi.login.mockReturnValue(
      envelope({ token: 'jwt', claimedOrders: 2, user: { _id: 'u1', name: 'Meera Iyer', email: 'meera@example.com', role: 'customer' } })
    )
    renderWithProviders(
      <>
        <ClaimedOrdersNotice />
        <LoginPage />
      </>,
      { url: '/login' }
    )

    await user.type(screen.getByLabelText('Email', { exact: true }), 'meera@example.com')
    await user.type(screen.getByLabelText('Password', { exact: true }), 'Password123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText(/We added 2 orders you placed as a guest/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(/We added 2 orders/)).not.toBeInTheDocument()
  })
})
