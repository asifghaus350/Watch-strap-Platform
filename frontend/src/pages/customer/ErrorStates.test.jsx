import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { addressApi, authApi, catalogApi, orderApi, productApi, watchApi, wishlistApi } from '../../api/endpoints'
import ProtectedRoute from '../../routes/ProtectedRoute'
import { envelope, renderWithProviders } from '../../test/render'
import AccountOverviewPage from './account/AccountOverviewPage'
import AddressesPage from './account/AddressesPage'
import WishlistPage from './account/WishlistPage'
import FindMyStrapPage from './FindMyStrapPage'
import ShopPage from './ShopPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  catalogApi: { categories: vi.fn(), collections: vi.fn(), lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  productApi: { list: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
  compatibilityApi: { search: vi.fn() },
  orderApi: { list: vi.fn() },
  wishlistApi: { get: vi.fn(), add: vi.fn(), remove: vi.fn() },
  // The wishlist also lists back-in-stock alerts (none here).
  stockAlertApi: { mine: vi.fn(() => Promise.resolve({ success: true, data: [] })), cancel: vi.fn() },
  addressApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), setDefault: vi.fn() },
}))

const outage = () => Promise.reject(new ApiError('Network error, please try again', 0))

beforeEach(() => {
  vi.clearAllMocks()
  for (const fn of Object.values(catalogApi)) fn.mockReturnValue(envelope([]))
})

const asSignedIn = (page) =>
  renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="*" element={page} />
      </Route>
    </Routes>
  )

const signIn = () => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
}

describe('Find My Strap when the watch list fails', () => {
  it('says the brands could not load and retries', async () => {
    const user = userEvent.setup()
    watchApi.brands.mockImplementationOnce(outage).mockReturnValue(envelope([{ _id: 'b1', name: 'Seiko', slug: 'seiko', type: 'traditional' }]))
    renderWithProviders(<FindMyStrapPage />, { url: '/find-my-strap' })

    expect(await screen.findByText('We could not load the watch brands.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Seiko' })).toBeInTheDocument()
  })

  it('says the lug widths could not load', async () => {
    watchApi.brands.mockReturnValue(envelope([]))
    catalogApi.lugWidths.mockImplementation(outage)
    renderWithProviders(<FindMyStrapPage />, { url: '/find-my-strap?by=width' })

    expect(await screen.findByText('We could not load the lug widths.')).toBeInTheDocument()
  })
})

describe('Shop with a filter that no longer exists', () => {
  it('shows no matches with a way to clear the filters instead of an error', async () => {
    const user = userEvent.setup()
    productApi.list.mockImplementationOnce(() => Promise.reject(new ApiError('Material not found', 404)))
    productApi.list.mockReturnValue(envelope([], { page: 1, limit: 12, total: 0, totalPages: 0 }))
    renderWithProviders(<ShopPage />, { url: '/shop?material=leather' })

    expect(await screen.findByText('Material not found. This link may be out of date.')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(productApi.list).toHaveBeenLastCalledWith(expect.not.objectContaining({ material: 'leather' })))
  })
})

describe('Shop search with a typo (C39)', () => {
  it('shows the results for the corrected words and says so', async () => {
    const user = userEvent.setup()
    productApi.list.mockReturnValue(
      envelope([{ _id: 'p1', name: 'Classic Tan Leather', slug: 'classic-tan-leather', fromPrice: 249900, image: null }], {
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
        didYouMean: 'leather',
      })
    )
    renderWithProviders(<ShopPage />, { url: '/shop?search=lether' })

    expect(await screen.findByRole('heading', { name: 'Results for “leather”' })).toBeInTheDocument()
    expect(screen.getByText(/No straps match “lether”/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Search for “leather” instead' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('search=leather'))
  })
})

describe('account pages when the API fails', () => {
  beforeEach(signIn)

  it('the overview shows an error instead of claiming there is nothing', async () => {
    const user = userEvent.setup()
    orderApi.list.mockImplementationOnce(outage).mockReturnValue(envelope([], { page: 1, limit: 10, total: 0, totalPages: 0 }))
    wishlistApi.get.mockReturnValue(envelope([]))
    addressApi.list.mockReturnValue(envelope([]))
    asSignedIn(<AccountOverviewPage />)

    expect(await screen.findByText('Network error, please try again')).toBeInTheDocument()
    expect(screen.queryByText('No orders yet')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
  })

  it('the wishlist offers a retry', async () => {
    const user = userEvent.setup()
    wishlistApi.get.mockImplementationOnce(outage).mockReturnValue(envelope([]))
    asSignedIn(<WishlistPage />)

    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument()
  })

  it('the addresses page offers a retry', async () => {
    const user = userEvent.setup()
    addressApi.list.mockImplementationOnce(outage).mockReturnValue(envelope([]))
    asSignedIn(<AddressesPage />)

    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No saved addresses')).toBeInTheDocument()
  })
})
