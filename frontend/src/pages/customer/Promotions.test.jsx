import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, cartApi } from '../../api/endpoints'
import { promotionsFor } from '../../hooks/usePromotions'
import { envelope, renderWithProviders } from '../../test/render'
import CartPage from './CartPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
}))

const line = (variantId, name, price) => ({
  variantId,
  quantity: 1,
  issue: null,
  product: { _id: `p-${variantId}`, name, slug: variantId },
  sku: variantId.toUpperCase(),
  image: null,
  color: { name: 'Black' },
  size: '20mm',
  unitPrice: price,
  lineTotal: price,
  maxQuantity: 5,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
})

describe('promotions in the cart', () => {
  it('shows the offers that apply, the free gift and a nudge towards the next offer', async () => {
    cartApi.get.mockReturnValue(
      envelope({
        items: [line('hfl', 'Heritage Leather', 249900), line('csc', 'Chevron Sailcloth', 249900)],
        gift: {
          ...line('pnl', 'Petite Nylon Loop', 0),
          isGift: true,
          promotionTitle: 'Free Petite Nylon Loop on orders over ₹4,999',
        },
        summary: {
          itemCount: 2,
          subtotal: 499800,
          promotionDiscount: 49900,
          promotions: [
            { promotionId: 'pr1', title: 'Buy 2 straps, get 20% off the second', type: 'second_item_discount', discount: 49900 },
            { promotionId: 'pr3', title: 'Free Petite Nylon Loop on orders over ₹4,999', type: 'free_gift', discount: 0 },
          ],
          promotionHints: [{ promotionId: 'pr2', title: 'Buy 2 nylon straps, get 1 free', message: 'Add 2 more straps to get: Buy 2 nylon straps, get 1 free' }],
          discount: 0,
          coupon: null,
          shipping: 0,
          total: 449900,
          freeShippingThreshold: 199900,
          amountToFreeShipping: 0,
          hasIssues: false,
        },
      })
    )
    renderWithProviders(<CartPage />)

    expect(await screen.findByText('Buy 2 straps, get 20% off the second')).toBeInTheDocument()
    expect(screen.getByText('−₹499')).toBeInTheDocument()
    expect(screen.getByText('Free gift', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByText('Petite Nylon Loop')).toBeInTheDocument()
    expect(screen.getAllByText('Free gift', { selector: 'span' })).toHaveLength(1)
    const hints = screen.getByRole('list', { name: 'Offers you are close to' })
    expect(within(hints).getByText('Add 2 more straps to get: Buy 2 nylon straps, get 1 free')).toBeInTheDocument()
    expect(screen.getByText('₹4,499')).toBeInTheDocument()
  })

  it('looks the same as before when no offer applies', async () => {
    cartApi.get.mockReturnValue(
      envelope({
        items: [line('hfl', 'Heritage Leather', 249900)],
        summary: { itemCount: 1, subtotal: 249900, shipping: 0, total: 249900, freeShippingThreshold: 199900, amountToFreeShipping: 0, hasIssues: false },
      })
    )
    renderWithProviders(<CartPage />)

    expect(await screen.findByText('Heritage Leather')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Offers you are close to' })).not.toBeInTheDocument()
    expect(screen.queryByText('Free gift')).not.toBeInTheDocument()
  })
})

describe('promotionsFor', () => {
  const product = { _id: 'p1', categoryIds: [{ _id: 'leather' }], collectionIds: [{ _id: 'heritage' }] }
  const offer = (scope) => ({ _id: JSON.stringify(scope), scope })

  it('matches the server: empty scope is everything, otherwise product, category or collection', () => {
    const offers = [
      offer({}),
      offer({ categoryIds: ['leather'] }),
      offer({ collectionIds: ['heritage'] }),
      offer({ productIds: ['p1'] }),
      offer({ categoryIds: ['nylon'] }),
      offer({ productIds: ['p2'], collectionIds: ['outdoor'] }),
    ]

    expect(promotionsFor(product, offers)).toHaveLength(4)
    expect(promotionsFor(product, offers).map((item) => item.scope)).not.toContainEqual({ categoryIds: ['nylon'] })
  })
})
