import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBundleApi, adminCatalogApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import BundlesPage from './pages/BundlesPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: { products: vi.fn() },
  adminBundleApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), remove: vi.fn() },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const set = (overrides) => ({
  _id: 'b1',
  name: 'Desk to Weekend',
  slug: 'desk-to-weekend',
  description: '',
  image: '',
  price: 419900,
  separately: 509800,
  saving: 89900,
  products: [
    { _id: 'p1', name: 'Heritage Leather', minPrice: 249900, isActive: true },
    { _id: 'p2', name: 'Regatta Sailcloth', minPrice: 259900, isActive: true },
  ],
  productIds: ['p1', 'p2'],
  isActive: true,
  sortOrder: 0,
  startAt: null,
  endAt: null,
  state: 'live',
  usage: { orders: 2, discount: 179800 },
  ...overrides,
})

const renderAdmin = () =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/sets" element={<BundlesPage />} />
      </Route>
    </Routes>,
    { url: '/admin/sets', path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
  adminBundleApi.list.mockReturnValue(envelope([set()], { page: 1, limit: 20, total: 1, totalPages: 1 }))
  adminCatalogApi.products.mockReturnValue(
    envelope([
      { _id: 'p3', name: 'Diver FKM Rubber', fromPrice: 299900 },
      { _id: 'p4', name: 'NATO Stripe Nylon', fromPrice: 119900 },
    ])
  )
})

describe('admin sets', () => {
  it('lists sets with their straps, saving, sales and state', async () => {
    renderAdmin()

    const row = (await screen.findByRole('button', { name: 'Edit Desk to Weekend' })).closest('tr')
    expect(row).toHaveTextContent('Heritage Leather + Regatta Sailcloth')
    expect(row).toHaveTextContent('Saves ₹899 on ₹5,098')
    expect(row).toHaveTextContent('2 orders')
    expect(row).toHaveTextContent('Live')
  })

  it('builds a new set from found straps and sends the price in paise', async () => {
    const user = userEvent.setup()
    adminBundleApi.create.mockImplementation((body) => envelope(set({ ...body, _id: 'b2' })))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'New set' }))
    const dialog = screen.getByRole('dialog', { name: 'New set' })
    await user.click(within(dialog).getByRole('button', { name: 'Create set' }))
    expect(within(dialog).getByText('Pick 2 to 4 straps')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Name'), 'Monsoon Duo')
    expect(within(dialog).getByLabelText('Address')).toHaveValue('monsoon-duo')
    await user.type(within(dialog).getByLabelText('Find a strap'), 'st')
    await user.click(await within(dialog).findByRole('button', { name: 'Add Diver FKM Rubber' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add NATO Stripe Nylon' }))
    await user.click(within(dialog).getByRole('button', { name: 'Move NATO Stripe Nylon up' }))

    await user.type(within(dialog).getByLabelText('Set price (₹)'), '4200')
    await user.click(within(dialog).getByRole('button', { name: 'Create set' }))
    expect(within(dialog).getByText('Make it lower than buying the straps separately')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Set price (₹)'))
    await user.type(within(dialog).getByLabelText('Set price (₹)'), '3499')
    expect(within(dialog).getByText('Separately from ₹4,198; saves ₹699')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create set' }))

    await waitFor(() => expect(adminBundleApi.create).toHaveBeenCalled())
    expect(adminBundleApi.create.mock.calls[0][0]).toMatchObject({
      name: 'Monsoon Duo',
      slug: 'monsoon-duo',
      productIds: ['p4', 'p3'],
      price: 349900,
      image: '',
      sortOrder: 0,
      isActive: true,
    })
    expect(await screen.findByText('Monsoon Duo created')).toBeInTheDocument()
  })

  it('turns a set off and deletes one after asking', async () => {
    const user = userEvent.setup()
    adminBundleApi.setStatus.mockReturnValue(envelope(set({ isActive: false })))
    adminBundleApi.remove.mockReturnValue(envelope({ _id: 'b1' }))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'Turn off Desk to Weekend' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(adminBundleApi.setStatus).toHaveBeenCalledWith('b1', false))

    await user.click(screen.getByRole('button', { name: 'Delete Desk to Weekend' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete Desk to Weekend?' })).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(adminBundleApi.remove).toHaveBeenCalledWith('b1'))
  })
})
