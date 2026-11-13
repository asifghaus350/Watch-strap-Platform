import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { addressApi, authApi, cartApi, couponApi, orderApi, paymentApi, settingsApi } from '../../api/endpoints'
import { DEFAULT_SETTINGS } from '../../config/site'
import { envelope, renderWithProviders } from '../../test/render'
import CheckoutPage from './CheckoutPage'
import MockPaymentPage from './MockPaymentPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  addressApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), setDefault: vi.fn() },
  orderApi: { quote: vi.fn(), place: vi.fn(), get: vi.fn(), list: vi.fn(), cancel: vi.fn() },
  paymentApi: { create: vi.fn(), verify: vi.fn() },
  settingsApi: { get: vi.fn() },
  couponApi: { offers: vi.fn() },
}))

/** The settings the server sends, with `onlinePayment` as it has it set up (D42). */
const withOnlinePayment = (onlinePayment) =>
  settingsApi.get.mockReturnValue(envelope({ ...DEFAULT_SETTINGS, features: { onlinePayment } }))

const summary = (overrides = {}) => ({
  itemCount: 1,
  subtotal: 249900,
  discount: 0,
  coupon: null,
  shipping: 0,
  tax: 0,
  total: 249900,
  hasIssues: false,
  ...overrides,
})

const quote = (overrides) => ({
  items: [
    {
      variantId: 'v1',
      quantity: 1,
      issue: null,
      product: { _id: 'p1', name: 'Heritage Leather', slug: 'heritage-leather' },
      color: { name: 'Tan' },
      size: '20mm',
      image: null,
      lineTotal: 249900,
    },
  ],
  summary: summary(overrides),
})

const addresses = [
  { _id: 'a1', fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', isDefault: false },
  { _id: 'a2', fullName: 'Asha Rao', phone: '9876543210', addressLine1: '5 Park Street', city: 'Kolkata', state: 'West Bengal', postalCode: '700016', isDefault: true },
]

const order = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-260930-0001',
  paymentMethod: 'cod',
  paymentStatus: 'pending',
  orderStatus: 'pending',
  total: 249900,
  actions: { canPay: false, canCancel: true, nextStatuses: [] },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  withOnlinePayment('demo')
  couponApi.offers.mockReturnValue(envelope([]))
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
  cartApi.get.mockReturnValue(envelope(quote()))
  addressApi.list.mockReturnValue(envelope(addresses))
  orderApi.quote.mockImplementation((code) => {
    if (!code) return envelope(quote())
    if (code === 'FLAT200') {
      return envelope(quote({ discount: 20000, total: 229900, coupon: { code: 'FLAT200', description: '₹200 off' } }))
    }
    return Promise.reject(new ApiError('This coupon has expired', 400))
  })
})

const renderCheckout = () => renderWithProviders(<CheckoutPage />, { url: '/checkout', path: '/checkout' })

describe('CheckoutPage', () => {
  it('places a cash-on-delivery order to the default address with an idempotency key', async () => {
    const user = userEvent.setup()
    orderApi.place.mockReturnValue(envelope(order()))
    renderCheckout()

    expect(await screen.findByRole('radio', { name: /5 Park Street/ })).toBeChecked()
    const place = screen.getByRole('button', { name: 'Place order · ₹2,499' })
    expect(screen.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()

    await user.type(screen.getByLabelText('Delivery instructions (optional)'), 'Call first')
    await user.click(place)

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/account/orders/o1?placed=1'))
    const [body, key] = orderApi.place.mock.calls[0]
    expect(body).toEqual({ addressId: 'a2', paymentMethod: 'cod', couponCode: undefined, notes: 'Call first' })
    expect(key).toMatch(/^[A-Za-z0-9_-]{8,}$/)
  })

  it('applies a coupon, shows the discount and explains a rejected one', async () => {
    const user = userEvent.setup()
    renderCheckout()

    const input = await screen.findByLabelText('Coupon code')
    await user.type(input, 'old10')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('This coupon has expired')).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'flat200')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(await screen.findByText('FLAT200')).toBeInTheDocument()
    expect(screen.getByText('−₹200')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Place order · ₹2,299' })).toBeInTheDocument()
  })

  it('lists the coupons shown on the site that fit the cart and applies one with a click', async () => {
    const user = userEvent.setup()
    couponApi.offers.mockReturnValue(
      envelope([
        { _id: 'c1', code: 'FLAT200', discountType: 'fixed', discountValue: 20000, appliesTo: 'straps', minimumOrderValue: 0, maximumDiscount: null },
        { _id: 'c2', code: 'BIG500', discountType: 'fixed', discountValue: 50000, appliesTo: 'both', minimumOrderValue: 499900, maximumDiscount: null },
        { _id: 'c3', code: 'WATCH1000', discountType: 'fixed', discountValue: 100000, appliesTo: 'watches', minimumOrderValue: 0, maximumDiscount: null },
      ])
    )
    renderCheckout()

    expect(await screen.findByText('Available offers')).toBeInTheDocument()
    expect(screen.getByText('Flat ₹200 off on straps')).toBeInTheDocument()
    // A watch coupon does not fit a strap cart.
    expect(screen.queryByText('WATCH1000')).not.toBeInTheDocument()
    // Short of its minimum: says how much more, and waits.
    expect(screen.getByText('Add ₹2,500 more to use it')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply BIG500' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Apply FLAT200' }))
    expect(await screen.findByText('−₹200')).toBeInTheDocument()
    expect(orderApi.quote).toHaveBeenLastCalledWith('FLAT200')
    expect(screen.queryByText('Available offers')).not.toBeInTheDocument()
  })

  it('shows an automatic offer and its free gift before the coupon', async () => {
    orderApi.quote.mockReturnValue(
      envelope({
        ...quote({
          promotionDiscount: 24900,
          promotions: [{ promotionId: 'pr1', title: 'Second strap 10% off', type: 'second_item_discount', discount: 24900 }],
          total: 225000,
        }),
        gift: {
          variantId: 'g1',
          quantity: 1,
          product: { _id: 'p9', name: 'Petite Nylon Loop' },
          color: { name: 'Black' },
          size: '16mm',
          unitPrice: 0,
          lineTotal: 0,
          isGift: true,
          promotionTitle: 'Free strap over ₹1,999',
        },
      })
    )
    renderCheckout()

    expect(await screen.findByText('Second strap 10% off')).toBeInTheDocument()
    expect(screen.getByText('−₹249')).toBeInTheDocument()
    expect(screen.getByText('Petite Nylon Loop')).toBeInTheDocument()
    expect(screen.getByText('Free gift')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Place order · ₹2,250' })).toBeInTheDocument()
  })

  it('sends online orders to the payment page', async () => {
    const user = userEvent.setup()
    orderApi.place.mockReturnValue(envelope(order({ paymentMethod: 'mock' })))
    renderCheckout()

    await user.click(await screen.findByRole('radio', { name: /Pay online/ }))
    await user.click(screen.getByRole('radio', { name: /12 MG Road/ }))
    await user.click(screen.getByRole('button', { name: 'Continue to payment · ₹2,499' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/checkout/pay/o1'))
    expect(orderApi.place.mock.calls[0][0]).toMatchObject({ addressId: 'a1', paymentMethod: 'mock' })
  })

  it('offers only cash on delivery when the server has no online payment', async () => {
    withOnlinePayment(null)
    renderCheckout()

    const online = await screen.findByRole('radio', { name: /Pay online/ })
    await waitFor(() => expect(online).toBeDisabled())
    expect(screen.getByText('Not available yet. Please choose cash on delivery.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()
  })

  it('shows why an order could not be placed and keeps the same key for a retry', async () => {
    const user = userEvent.setup()
    orderApi.place
      .mockRejectedValueOnce(new ApiError('Heritage Leather sold out while you were checking out.', 409))
      .mockReturnValueOnce(envelope(order()))
    renderCheckout()

    await user.click(await screen.findByRole('button', { name: 'Place order · ₹2,499' }))
    expect(await screen.findByText(/sold out while you were checking out/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Place order · ₹2,499' }))
    await waitFor(() => expect(orderApi.place).toHaveBeenCalledTimes(2))
    expect(orderApi.place.mock.calls[1][1]).toBe(orderApi.place.mock.calls[0][1])
  })

  it('blocks checkout while items need attention', async () => {
    orderApi.quote.mockReturnValue(envelope(quote({ hasIssues: true })))
    renderCheckout()

    expect(await screen.findByRole('button', { name: /Place order/ })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Review your cart' })).toHaveAttribute('href', '/cart')
  })

  it('asks for an address first when none is saved', async () => {
    addressApi.list.mockReturnValue(envelope([]))
    renderCheckout()

    expect(await screen.findByLabelText('House number and street')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })

  it('saves a typed address when the order is placed without pressing Save address', async () => {
    const user = userEvent.setup()
    addressApi.list.mockReturnValue(envelope([]))
    addressApi.create.mockReturnValue(envelope({ ...addresses[0], _id: 'a9', isDefault: true }))
    orderApi.place.mockReturnValue(envelope(order()))
    renderCheckout()

    const place = await screen.findByRole('button', { name: 'Place order · ₹2,499' })
    await user.type(screen.getByLabelText('Full name'), 'Mohammad Asif')
    await user.click(place)
    expect(await screen.findByText('Check the delivery address above')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeInTheDocument()
    expect(orderApi.place).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Mobile number'), '08439451992')
    await user.type(screen.getByLabelText('House number and street'), 'Hostel 3, B Block, Gachibowli')
    await user.type(screen.getByLabelText('City'), 'Hyderabad')
    await user.selectOptions(screen.getByLabelText('State'), 'Telangana')
    await user.type(screen.getByLabelText('PIN code'), '500032')
    await user.click(place)

    await waitFor(() => expect(orderApi.place).toHaveBeenCalled())
    expect(addressApi.create).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Mohammad Asif', postalCode: '500032', state: 'Telangana' }))
    expect(orderApi.place.mock.calls[0][0]).toMatchObject({ addressId: 'a9', paymentMethod: 'cod' })
  })

  it('shows an empty state without asking for prices when the cart is empty', async () => {
    cartApi.get.mockReturnValue(envelope({ items: [], summary: summary({ itemCount: 0 }) }))
    renderCheckout()

    expect(await screen.findByText('Add a strap to your cart before checking out.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument()
    expect(orderApi.quote).not.toHaveBeenCalled()
  })

  it('shows an error with a retry when the cart cannot load', async () => {
    const user = userEvent.setup()
    cartApi.get.mockImplementationOnce(() => Promise.reject(new ApiError('Network error, please try again', 0)))
    renderCheckout()

    expect(await screen.findByText('Network error, please try again')).toBeInTheDocument()
    expect(orderApi.quote).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Place order · ₹2,499' })).toBeInTheDocument()
  })

  it('shows the empty state when the cart was emptied elsewhere', async () => {
    orderApi.quote.mockRejectedValue(new ApiError('Your cart is empty', 400))
    renderCheckout()

    expect(await screen.findByText('Add a strap to your cart before checking out.')).toBeInTheDocument()
  })
})

describe('MockPaymentPage', () => {
  const renderPayment = () =>
    renderWithProviders(<MockPaymentPage />, { url: '/checkout/pay/o1', path: '/checkout/pay/:orderId' })

  beforeEach(() => {
    orderApi.get.mockReturnValue(
      envelope(order({ paymentMethod: 'mock', actions: { canPay: true, canCancel: true, nextStatuses: [] } }))
    )
    paymentApi.create.mockReturnValue(envelope({ paymentId: 'pay1', providerOrderId: 'mockpay_order_1' }))
  })

  it('confirms the order after a successful payment', async () => {
    const user = userEvent.setup()
    paymentApi.verify.mockReturnValue(envelope({ payment: { status: 'paid' }, order: { orderStatus: 'confirmed' } }))
    renderPayment()

    await user.click(await screen.findByRole('button', { name: 'Pay ₹2,499' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/account/orders/o1?placed=1'))
    expect(paymentApi.verify).toHaveBeenCalledWith({ paymentId: 'pay1', providerOrderId: 'mockpay_order_1', outcome: 'success' }, 'o1')
  })

  it('stays on the page after a failed payment so the customer can retry', async () => {
    const user = userEvent.setup()
    paymentApi.verify.mockReturnValue(envelope({ payment: { status: 'failed' }, order: { orderStatus: 'pending' } }))
    renderPayment()

    await user.click(await screen.findByRole('button', { name: 'Simulate a failed payment' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Your bank declined the payment')
    expect(screen.getByRole('button', { name: 'Pay ₹2,499' })).toBeEnabled()
  })

  describe('with Razorpay', () => {
    let options
    beforeEach(() => {
      withOnlinePayment('razorpay')
      paymentApi.create.mockReturnValue(
        envelope({ paymentId: 'pay1', provider: 'razorpay', providerOrderId: 'order_R1', keyId: 'rzp_test_key', amount: 249900, currency: 'INR', orderNumber: 'WS-260930-0001', prefill: { name: 'Asha Rao' } })
      )
      window.Razorpay = vi.fn(function Razorpay(given) {
        options = given
        this.open = vi.fn()
      })
    })
    afterEach(() => {
      delete window.Razorpay
    })

    it('opens Razorpay and verifies with its payment id and signature', async () => {
      const user = userEvent.setup()
      paymentApi.verify.mockReturnValue(envelope({ payment: { status: 'paid' }, order: { orderStatus: 'confirmed' } }))
      renderPayment()

      expect(await screen.findByText(/Razorpay's secure window/)).toBeInTheDocument()
      expect(screen.queryByText(/Demo payment page/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Simulate a failed payment' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Pay ₹2,499' }))
      await waitFor(() => expect(window.Razorpay).toHaveBeenCalled())
      expect(options).toMatchObject({ key: 'rzp_test_key', order_id: 'order_R1', amount: 249900, prefill: { name: 'Asha Rao' } })
      options.handler({ razorpay_payment_id: 'pay_X', razorpay_signature: 'sig' })

      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/account/orders/o1?placed=1'))
      expect(paymentApi.verify).toHaveBeenCalledWith(
        { paymentId: 'pay1', providerOrderId: 'order_R1', outcome: 'success', gatewayPaymentId: 'pay_X', signature: 'sig' },
        'o1'
      )
    })

    it('does nothing when the customer closes the Razorpay window', async () => {
      const user = userEvent.setup()
      renderPayment()

      await screen.findByText(/Razorpay's secure window/)
      await user.click(screen.getByRole('button', { name: 'Pay ₹2,499' }))
      await waitFor(() => expect(window.Razorpay).toHaveBeenCalled())
      options.modal.ondismiss()

      await waitFor(() => expect(screen.getByRole('button', { name: 'Pay ₹2,499' })).toBeEnabled())
      expect(paymentApi.verify).not.toHaveBeenCalled()
    })
  })

  it('leaves the page when there is nothing to pay', async () => {
    orderApi.get.mockReturnValue(envelope(order({ paymentStatus: 'paid', actions: { canPay: false } })))
    renderPayment()

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/account\/orders\/o1$/))
  })
})
