import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, cartApi } from '../../api/endpoints'
import { useCart } from '../../context/CartContext'
import { envelope, renderWithProviders } from '../../test/render'
import CartPage from './CartPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: {
    get: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    merge: vi.fn(),
    preview: vi.fn(),
  },
}))

const line = (overrides = {}) => ({
  variantId: 'v1',
  quantity: 1,
  issue: null,
  product: { _id: 'p1', name: 'Heritage Leather', slug: 'heritage-leather' },
  sku: 'HFL-20-TAN',
  image: null,
  color: { name: 'Tan' },
  size: '20mm',
  unitPrice: 249900,
  lineTotal: 249900,
  maxQuantity: 5,
  ...overrides,
})

/** Mirrors the API: prices whatever items it receives. */
const pricedPreview = ({ maxQuantity = 5, issue = null } = {}) =>
  cartApi.preview.mockImplementation((items) =>
    envelope({
      items: items.map((item) =>
        line({ variantId: item.variantId, quantity: item.quantity, lineTotal: 249900 * item.quantity, maxQuantity, issue })
      ),
      summary: {
        itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
        subtotal: items.reduce((sum, item) => sum + 249900 * item.quantity, 0),
        shipping: 0,
        total: items.reduce((sum, item) => sum + 249900 * item.quantity, 0),
        freeShippingThreshold: 199900,
        amountToFreeShipping: 0,
        hasIssues: Boolean(issue),
      },
    })
  )

/** A button that adds a strap through the cart context, like the product page. */
function AddButton() {
  const { addItem } = useCart()
  return (
    <button type="button" onClick={() => addItem('v1', 1).catch((error) => (document.title = error.message))}>
      add strap
    </button>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  pricedPreview()
})

describe('guest cart', () => {
  it('shows an empty cart with ways to shop', async () => {
    renderWithProviders(<CartPage />, { url: '/cart' })

    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Find my strap' })).toHaveAttribute('href', '/find-my-strap')
  })

  it('keeps items in the browser, prices them on the server and updates quantities', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 1 }]))
    renderWithProviders(<CartPage />, { url: '/cart' })

    expect(await screen.findByRole('link', { name: 'Heritage Leather' })).toBeInTheDocument()
    expect(screen.getByText('Tan · 20mm')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))

    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('ws_guest_cart'))).toEqual([{ variantId: 'v1', quantity: 2 }])
    )
    expect(await screen.findByText('Subtotal (2 items)')).toBeInTheDocument()
  })

  it('refuses a quantity above the stock before saving it', async () => {
    const user = userEvent.setup()
    pricedPreview({ issue: 'limited_stock', maxQuantity: 1 })
    renderWithProviders(<AddButton />)

    await user.click(screen.getByRole('button', { name: 'add strap' }))

    await waitFor(() => expect(document.title).toBe('Only 1 left in stock'))
    expect(localStorage.getItem('ws_guest_cart')).toBeNull()
  })

  it('flags lines that need attention', async () => {
    localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 1 }]))
    pricedPreview({ issue: 'out_of_stock' })
    renderWithProviders(<CartPage />, { url: '/cart' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Out of stock')
    expect(screen.getByText('Some items need attention before checkout.')).toBeInTheDocument()
  })
})

describe('after login', () => {
  it('merges the guest cart into the account and clears the browser copy', async () => {
    localStorage.setItem('ws_token', 'jwt')
    localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 2 }]))
    authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha', email: 'asha@example.com', role: 'customer' } }))
    cartApi.get.mockReturnValue(envelope({ items: [], summary: { itemCount: 0, subtotal: 0, shipping: 0, total: 0 } }))
    cartApi.merge.mockReturnValue(
      envelope({
        items: [line({ quantity: 2, lineTotal: 499800 })],
        summary: { itemCount: 2, subtotal: 499800, shipping: 0, total: 499800, freeShippingThreshold: 199900, amountToFreeShipping: 0 },
        skipped: 0,
      })
    )

    renderWithProviders(<CartPage />, { url: '/cart' })

    await waitFor(() => expect(cartApi.merge).toHaveBeenCalledWith([{ variantId: 'v1', quantity: 2 }]))
    expect(await screen.findByText('Subtotal (2 items)')).toBeInTheDocument()
    expect(localStorage.getItem('ws_guest_cart')).toBeNull()
  })

  it('forgets the stored guest cart while merging, and keeps it when the merge fails', async () => {
    localStorage.setItem('ws_token', 'jwt')
    localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 1 }]))
    authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha', email: 'asha@example.com', role: 'customer' } }))
    cartApi.get.mockReturnValue(envelope({ items: [], summary: { itemCount: 0, subtotal: 0, shipping: 0, total: 0 } }))
    let fail
    // A page load during this request must not find the guest cart and send it again.
    cartApi.merge.mockReturnValue(new Promise((resolve, reject) => (fail = reject)))

    renderWithProviders(<CartPage />, { url: '/cart' })

    await waitFor(() => expect(cartApi.merge).toHaveBeenCalled())
    expect(localStorage.getItem('ws_guest_cart')).toBeNull()
    fail(new Error('Network error'))
    await waitFor(() => expect(JSON.parse(localStorage.getItem('ws_guest_cart'))).toEqual([{ variantId: 'v1', quantity: 1 }]))
  })
})
