import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminCatalogApi, adminExportApi, adminInventoryApi, adminPromotionApi, adminUserApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import CustomersPage from './pages/CustomersPage'
import InventoryPage from './pages/InventoryPage'
import PromotionsPage from './pages/PromotionsPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminInventoryApi: { list: vi.fn(), adjust: vi.fn(), history: vi.fn() },
  adminUserApi: { list: vi.fn(), create: vi.fn() },
  adminPromotionApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn() },
  adminCatalogApi: { list: vi.fn() },
  adminExportApi: { download: vi.fn() },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }
const page = (total) => ({ page: 1, limit: 20, total, totalPages: total ? 1 : 0 })

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/inventory" element={<InventoryPage />} />
        <Route path="admin/customers" element={<CustomersPage />} />
        <Route path="admin/promotions" element={<PromotionsPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
  adminInventoryApi.list.mockReturnValue(envelope([], page(0)))
  adminUserApi.list.mockReturnValue(envelope([], page(0)))
  adminPromotionApi.list.mockReturnValue(envelope([{ _id: 'pr1', name: 'Second strap 20% off', title: 'Second strap 20% off', type: 'second_item_discount', percentOff: 20, isActive: true, state: 'live', usage: { orders: 2, discount: 30000 } }], page(1)))
  adminCatalogApi.list?.mockReturnValue(envelope([]))
  adminExportApi.download.mockResolvedValue({ blob: new Blob(['x']), filename: 'customers-2026-10-09.csv', rows: 3 })
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
  globalThis.URL.revokeObjectURL = vi.fn()
})

describe('inventory: out of stock only', () => {
  it('switches between the low-stock and out-of-stock filters and exports with them', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/inventory?lowStock=true')

    const out = await screen.findByRole('switch', { name: 'Out of stock only' })
    await user.click(out)
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin\/inventory\?outOfStock=true$/)
    await waitFor(() => expect(adminInventoryApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ outOfStock: 'true', lowStock: undefined })))
    expect(screen.getByRole('switch', { name: 'Low stock only' })).toHaveAttribute('aria-checked', 'false')
    expect(await screen.findByText('Nothing is out of stock')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Download CSV' }))
    await waitFor(() => expect(adminExportApi.download).toHaveBeenCalledWith('inventory', { lowStock: undefined, outOfStock: 'true', search: '' }))
  })
})

describe('CSV downloads', () => {
  it('downloads customers with the list filters and says how many rows', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/customers?role=customer&search=asha')

    await user.click(await screen.findByRole('button', { name: 'Download CSV' }))
    await waitFor(() => expect(adminExportApi.download).toHaveBeenCalledWith('customers', { search: 'asha', role: 'customer', isActive: undefined }))
    expect(await screen.findByText('Downloaded customers-2026-10-09.csv (3 rows)')).toBeInTheDocument()
    expect(URL.createObjectURL).toHaveBeenCalled()
  })

  it('shows the server message when a download fails', async () => {
    const user = userEvent.setup()
    adminExportApi.download.mockRejectedValue(new ApiError('More than 50,000 accounts. Narrow the filters and export again.', 413))
    renderAdmin('/admin/customers')

    await user.click(await screen.findByRole('button', { name: 'Download CSV' }))
    expect(await screen.findByText('More than 50,000 accounts. Narrow the filters and export again.')).toBeInTheDocument()
  })

  it('downloads promotion usage for a period and one offer', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/promotions')

    await user.click(await screen.findByRole('button', { name: 'Usage CSV' }))
    const dialog = screen.getByRole('dialog', { name: 'Promotion usage' })
    const from = within(dialog).getByLabelText('From')
    expect(from.value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    await user.clear(from)
    await user.type(from, '2026-10-01')
    await user.selectOptions(within(dialog).getByLabelText('Offer'), 'pr1')
    await user.click(within(dialog).getByRole('button', { name: 'Download CSV' }))

    await waitFor(() =>
      expect(adminExportApi.download).toHaveBeenCalledWith('promotion-usage', expect.objectContaining({ from: '2026-10-01', promotionId: 'pr1' }))
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
