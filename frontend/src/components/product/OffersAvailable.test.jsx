import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { couponApi, promotionApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import OffersAvailable from './OffersAvailable'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  promotionApi: { live: vi.fn() },
  couponApi: { offers: vi.fn() },
}))

beforeEach(() => {
  vi.clearAllMocks()
  promotionApi.live.mockReturnValue(envelope([{ _id: 'pr1', title: 'Second strap 10% off', appliesTo: 'straps', scope: {} }]))
  couponApi.offers.mockReturnValue(
    envelope([
      { _id: 'c1', code: 'WATCH500', discountType: 'fixed', discountValue: 50000, appliesTo: 'watches', minimumOrderValue: 1000000, maximumDiscount: null },
      { _id: 'c2', code: 'STRAP10', discountType: 'percentage', discountValue: 10, appliesTo: 'straps', minimumOrderValue: 0, maximumDiscount: 30000, description: 'For new customers' },
    ])
  )
})

describe('Offers available', () => {
  it('shows a watch only its watch coupons, with the code to copy', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderWithProviders(<OffersAvailable product={{ _id: 'w1', kind: 'watch' }} />)

    expect(await screen.findByText('Flat ₹500 off on watches above ₹10,000')).toBeInTheDocument()
    expect(screen.queryByText('STRAP10')).not.toBeInTheDocument()
    expect(screen.queryByText('Second strap 10% off')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Copy code WATCH500' }))
    expect(writeText).toHaveBeenCalledWith('WATCH500')
    expect(await screen.findByText('Copied')).toBeInTheDocument()
  })

  it('shows a strap its running offers and strap coupons', async () => {
    renderWithProviders(<OffersAvailable product={{ _id: 'p1', kind: 'strap', categoryIds: [], collectionIds: [] }} />)
    expect(await screen.findByText('Second strap 10% off')).toBeInTheDocument()
    expect(await screen.findByText('10% off, up to ₹300 on straps')).toBeInTheDocument()
    expect(screen.getByText('For new customers')).toBeInTheDocument()
    expect(screen.queryByText('WATCH500')).not.toBeInTheDocument()
  })
})
