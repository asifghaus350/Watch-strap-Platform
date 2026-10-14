import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { promotionApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import ProductCard from './ProductCard'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  promotionApi: { live: vi.fn() },
}))

beforeEach(() => {
  promotionApi.live.mockReturnValue(envelope([]))
})

const product = {
  _id: 'p1',
  name: 'Vintage Suede',
  slug: 'vintage-suede',
  image: 'https://example.com/suede.png',
  fromPrice: 229900,
  variantCount: 3,
  inStock: true,
  onSale: false,
  isNewArrival: false,
  ratingAvg: 4.7,
  ratingCount: 54,
}

describe('ProductCard', () => {
  it('shows name, "From" price, rating and links to the product', () => {
    renderWithProviders(<ProductCard product={product} />)

    const link = screen.getByRole('link', { name: 'Vintage Suede' })
    expect(link).toHaveAttribute('href', '/products/vintage-suede')
    expect(screen.getByText('From')).toBeInTheDocument()
    expect(screen.getByText('₹2,299')).toBeInTheDocument()
    expect(screen.getByText('(54 reviews)')).toBeInTheDocument()
  })

  it('shows sale, new and out-of-stock badges', () => {
    renderWithProviders(
      <ProductCard product={{ ...product, onSale: true, isNewArrival: true, inStock: false }} />
    )

    expect(screen.getByText('Sale')).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('Out of stock')).toBeInTheDocument()
  })

  it('preselects the first matching variant from Find My Strap', () => {
    renderWithProviders(<ProductCard product={{ ...product, matchingVariantIds: ['v9', 'v10'] }} />)

    expect(screen.getByRole('link', { name: 'Vintage Suede' })).toHaveAttribute(
      'href',
      '/products/vintage-suede?variant=v9'
    )
  })

  it('shows an "Offer" badge for an offer aimed at the strap, not for one that covers everything', async () => {
    promotionApi.live.mockReturnValue(
      envelope([
        { _id: 'everything', title: 'Free delivery', type: 'free_shipping', scope: { categoryIds: [], collectionIds: [], productIds: [] } },
        { _id: 'suede', title: 'Suede: second strap 20% off', type: 'second_item_discount', scope: { categoryIds: ['c-suede'], collectionIds: [], productIds: [] } },
      ])
    )
    renderWithProviders(<ProductCard product={{ ...product, categoryIds: ['c-suede'], collectionIds: [] }} />)

    expect(await screen.findByText('Offer')).toBeInTheDocument()
    expect(screen.getByText(': Suede: second strap 20% off')).toBeInTheDocument()
  })

  it('shows no offer badge when only store-wide offers run', async () => {
    promotionApi.live.mockReturnValue(envelope([{ _id: 'everything', title: 'Free delivery', type: 'free_shipping', scope: {} }]))
    renderWithProviders(<ProductCard product={{ ...product, categoryIds: ['c-leather'], collectionIds: [] }} />)

    expect(await screen.findByRole('link', { name: 'Vintage Suede' })).toBeInTheDocument()
    expect(screen.queryByText('Offer')).not.toBeInTheDocument()
  })
})
