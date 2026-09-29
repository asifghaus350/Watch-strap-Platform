import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithProviders } from '../../test/render'
import ProductCard from './ProductCard'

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
})
