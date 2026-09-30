import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminApi, authApi } from '../api/endpoints'
import { Route, Routes } from 'react-router-dom'

import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import { shiftDay, todayInIndia } from './format'
import DashboardPage from './pages/DashboardPage'
import ReportsPage from './pages/ReportsPage'
import { dashboardData } from './test/fixtures'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminApi: { dashboard: vi.fn(), salesReport: vi.fn(), salesCsv: vi.fn() },
}))

const report = (overrides = {}) => ({
  range: { from: '2026-09-01', to: '2026-09-30' },
  summary: {
    orders: 12,
    units: 15,
    grossSales: 2600000,
    discounts: 60000,
    shipping: 29700,
    revenue: 2569700,
    couponOrders: 3,
    cancelledOrders: 2,
    returnedOrders: 1,
    refunded: 149900,
    averageOrderValue: 214142,
  },
  byDay: [
    { date: '2026-09-29', orders: 1, revenue: 99900 },
    { date: '2026-09-30', orders: 2, revenue: 249800 },
  ],
  byPaymentMethod: [
    { method: 'cod', orders: 8, revenue: 1669700 },
    { method: 'mock', orders: 4, revenue: 900000 },
  ],
  topProducts: [{ productId: 'p1', name: 'Heritage Leather', units: 7, revenue: 1749300 }],
  ...overrides,
})

/** Renders an admin page behind the admin guard, as in the app. */
const renderAdminPage = (page, url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="*" element={page} />
      </Route>
    </Routes>,
    { url, path: '/admin/*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' } }))
})

describe('DashboardPage', () => {
  it('shows headline numbers, the revenue chart and what needs attention', async () => {
    adminApi.dashboard.mockReturnValue(envelope(dashboardData()))
    renderAdminPage(<DashboardPage />, '/admin')

    expect(await screen.findByText('₹4,096')).toBeInTheDocument()
    expect(screen.getByText('2 orders')).toBeInTheDocument()
    expect(screen.getByText('₹25,198')).toBeInTheDocument()
    expect(screen.getByText('▲ 25.5%')).toBeInTheDocument()
    expect(screen.getByText('▼ 10%')).toBeInTheDocument()

    const chart = screen.getByRole('table', { name: 'Revenue per day for the last 30 days' })
    expect(within(chart).getAllByRole('row')).toHaveLength(31)

    expect(screen.getByRole('link', { name: /COD orders to confirm\s*2/ })).toHaveAttribute(
      'href',
      '/admin/orders?status=pending&paymentMethod=cod'
    )
    expect(screen.getByRole('link', { name: /Variants low on stock\s*3/ })).toHaveAttribute('href', '/admin/inventory?lowStock=true')
    expect(screen.getByText('Out of stock')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'WS-260930-0007' })).toHaveAttribute('href', '/admin/orders/o1')
  })

  it('says when there is nothing to compare with', async () => {
    const data = dashboardData()
    data.sales.last30Days.revenueChange = null
    adminApi.dashboard.mockReturnValue(envelope(data))
    renderAdminPage(<DashboardPage />, '/admin')

    expect(await screen.findByText('No earlier sales to compare')).toBeInTheDocument()
  })

  it('offers a retry when the dashboard cannot load', async () => {
    const user = userEvent.setup()
    adminApi.dashboard.mockRejectedValueOnce(new ApiError('Server error', 500)).mockReturnValue(envelope(dashboardData()))
    renderAdminPage(<DashboardPage />, '/admin')

    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('₹4,096')).toBeInTheDocument()
  })
})

describe('ReportsPage', () => {
  const renderReports = (url = '/admin/reports') => renderAdminPage(<ReportsPage />, url)

  afterEach(() => vi.restoreAllMocks())

  it('reports the last 30 days by default', async () => {
    adminApi.salesReport.mockReturnValue(envelope(report()))
    renderReports()

    expect(await screen.findByText('₹25,697')).toBeInTheDocument()
    const today = todayInIndia()
    expect(adminApi.salesReport).toHaveBeenCalledWith({ from: shiftDay(today, -29), to: today })
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('3 orders used a coupon')).toBeInTheDocument()
    expect(screen.getByText('Cash on delivery')).toBeInTheDocument()
    expect(screen.getByText('· 65%')).toBeInTheDocument()
  })

  it('switches period with a preset or custom dates, keeping it in the URL', async () => {
    const user = userEvent.setup()
    adminApi.salesReport.mockReturnValue(envelope(report()))
    renderReports()
    await screen.findByText('₹25,697')

    await user.click(screen.getByRole('button', { name: 'Last 7 days' }))
    const today = todayInIndia()
    expect(screen.getByTestId('location')).toHaveTextContent(`/admin/reports?from=${shiftDay(today, -6)}&to=${today}`)

    const from = screen.getByLabelText('From')
    const to = screen.getByLabelText('To')
    await user.clear(from)
    await user.type(from, '2026-09-20')
    await user.clear(to)
    await user.type(to, '2026-09-10')
    await user.click(screen.getByRole('button', { name: 'Show' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The start date must be on or before the end date')

    await user.clear(to)
    await user.type(to, '2026-09-25')
    await user.click(screen.getByRole('button', { name: 'Show' }))
    await waitFor(() => expect(adminApi.salesReport).toHaveBeenLastCalledWith({ from: '2026-09-20', to: '2026-09-25' }))
  })

  it('downloads the period as a CSV file', async () => {
    const user = userEvent.setup()
    adminApi.salesReport.mockReturnValue(envelope(report()))
    adminApi.salesCsv.mockResolvedValue(new Blob(['a,b'], { type: 'text/csv' }))
    URL.createObjectURL = vi.fn(() => 'blob:report')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderReports('/admin/reports?from=2026-09-01&to=2026-09-30')

    await user.click(await screen.findByRole('button', { name: 'Download CSV' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(adminApi.salesCsv).toHaveBeenCalledWith({ from: '2026-09-01', to: '2026-09-30' })
    expect(click.mock.contexts[0].download).toBe('sales-2026-09-01-to-2026-09-30.csv')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:report')
  })
})
