import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, bundleApi, cartApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import ProductSets from '../../components/product/ProductSets'
import { BundlePage, BundlesPage } from './BundlePages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn(), addMany: vi.fn() },
  bundleApi: { list: vi.fn(), bySlug: vi.fn() },
}))

const card = {
  _id: 'b1',
  name: 'Desk to Weekend',
  slug: 'desk-to-weekend',
  description: 'Leather for the office, sailcloth for the weekend.',
  image: '',
  price: 419900,
  separately: 509800,
  saving: 89900,
  products: [
    { _id: 'p1', name: 'Heritage Leather', slug: 'heritage', image: 'https://example.com/h.jpg', minPrice: 249900 },
    { _id: 'p2', name: 'Regatta Sailcloth', slug: 'regatta', image: 'https://example.com/r.jpg', minPrice: 259900 },
  ],
}

const variant = (id, price, color, width, stock = 5) => ({
  _id: id,
  price,
  stock,
  images: [],
  colorId: { _id: color, name: color === 'tan' ? 'Tan' : 'Navy', hexCode: '#a0522d' },
  lugWidthId: { label: width },
})

const detail = {
  ...card,
  products: [
    { ...card.products[0], variants: [variant('h20', 249900, 'tan', '20mm'), variant('h22', 269900, 'tan', '22mm')] },
    { ...card.products[1], variants: [variant('r20', 259900, 'navy', '20mm'), variant('r22', 259900, 'navy', '22mm', 0)] },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  bundleApi.list.mockReturnValue(envelope([card]))
  bundleApi.bySlug.mockReturnValue(envelope(detail))
  cartApi.preview.mockImplementation((items) =>
    envelope({ items: items.map((item) => ({ ...item, issue: null, maxQuantity: 10, product: { name: 'Strap' } })), summary: {} })
  )
})

describe('strap sets', () => {
  it('lists the sets with their price and saving', async () => {
    renderWithProviders(<BundlesPage />)

    const link = await screen.findByRole('link', { name: /Desk to Weekend/ })
    expect(link).toHaveAttribute('href', '/sets/desk-to-weekend')
    expect(link).toHaveTextContent('Heritage Leather + Regatta Sailcloth')
    expect(link).toHaveTextContent('₹4,199')
    expect(link).toHaveTextContent('Save ₹899')
  })

  it('picks one size for every strap, shows the saving and adds the set for a guest', async () => {
    const user = userEvent.setup()
    renderWithProviders(<BundlePage />, { url: '/sets/desk-to-weekend', path: '/sets/:slug' })

    expect(await screen.findByRole('heading', { name: 'Desk to Weekend' })).toBeInTheDocument()
    expect(screen.getByText('Bought separately').nextSibling).toHaveTextContent('₹5,098')
    expect(screen.getByText('You save').nextSibling).toHaveTextContent('₹899')

    // 22mm: the sailcloth is sold out in navy 22mm.
    await user.click(screen.getByRole('button', { name: '22mm' }))
    expect(screen.getByRole('button', { name: 'Heritage Leather: 22mm' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Add the set to cart' })).toBeDisabled()
    expect(screen.getByText('Regatta Sailcloth: pick a size and colour in stock.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Regatta Sailcloth: 20mm' }))
    expect(screen.getByText('Bought separately').nextSibling).toHaveTextContent('₹5,298')
    expect(screen.getByText('You save').nextSibling).toHaveTextContent('₹1,099')
    await user.click(screen.getByRole('button', { name: 'Add the set to cart' }))

    expect(await screen.findByText('Desk to Weekend added to cart')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('ws_guest_cart'))).toEqual([
      { variantId: 'h22', quantity: 1 },
      { variantId: 'r20', quantity: 1 },
    ])
  })

  it('picks another colour in stock when one size for all would hit a sold-out colour', async () => {
    const user = userEvent.setup()
    const grey = { ...variant('r22g', 259900, 'grey', '22mm'), colorId: { _id: 'grey', name: 'Grey', hexCode: '#888888' } }
    bundleApi.bySlug.mockReturnValue(envelope({ ...detail, products: [detail.products[0], { ...detail.products[1], variants: [...detail.products[1].variants, grey] }] }))
    renderWithProviders(<BundlePage />, { url: '/sets/desk-to-weekend', path: '/sets/:slug' })

    await user.click(await screen.findByRole('button', { name: '22mm' }))
    expect(screen.getByRole('button', { name: 'Regatta Sailcloth: Grey' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Regatta Sailcloth: 22mm' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Add the set to cart' })).toBeEnabled()
  })

  it('adds the set to a signed-in cart in one request and shows a refusal', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha', email: 'asha@example.com' } }))
    cartApi.get.mockReturnValue(envelope({ items: [], summary: {} }))
    cartApi.addMany.mockRejectedValue(new ApiError('Regatta Sailcloth: Only 1 left in stock', 409))
    renderWithProviders(<BundlePage />, { url: '/sets/desk-to-weekend', path: '/sets/:slug' })

    await user.click(await screen.findByRole('button', { name: 'Add the set to cart' }))
    await waitFor(() =>
      expect(cartApi.addMany).toHaveBeenCalledWith([
        { variantId: 'h20', quantity: 1 },
        { variantId: 'r20', quantity: 1 },
      ])
    )
    expect(await screen.findByText('Regatta Sailcloth: Only 1 left in stock')).toBeInTheDocument()
  })

  it('says when a set is gone', async () => {
    bundleApi.bySlug.mockRejectedValue(new ApiError('Set not found', 404))
    renderWithProviders(<BundlePage />, { url: '/sets/old', path: '/sets/:slug' })
    expect(await screen.findByText('Set not found')).toBeInTheDocument()
  })

  it('offers the sets on the product page', async () => {
    renderWithProviders(<ProductSets product={{ _id: 'p1' }} />)

    const box = await screen.findByRole('region', { name: 'Save with a set' })
    expect(bundleApi.list).toHaveBeenCalledWith({ productId: 'p1' })
    expect(within(box).getByRole('link')).toHaveTextContent('With Regatta Sailcloth: both for ₹4,199, save ₹899')
  })
})
