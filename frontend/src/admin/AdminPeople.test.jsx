import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminCouponApi, adminInventoryApi, adminUserApi, authApi, orderApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import CouponsPage from './pages/CouponsPage'
import CustomerDetailPage from './pages/CustomerDetailPage'
import CustomersPage from './pages/CustomersPage'
import InventoryPage from './pages/InventoryPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  orderApi: { list: vi.fn() },
  adminInventoryApi: { list: vi.fn(), adjust: vi.fn(), history: vi.fn() },
  adminUserApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn() },
  adminCouponApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn() },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }
const page = (total) => ({ page: 1, limit: 20, total, totalPages: total ? 1 : 0 })

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/inventory" element={<InventoryPage />} />
        <Route path="admin/customers" element={<CustomersPage />} />
        <Route path="admin/customers/:id" element={<CustomerDetailPage />} />
        <Route path="admin/coupons" element={<CouponsPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
})

describe('InventoryPage', () => {
  const ROW = {
    variantId: 'v1',
    sku: 'HFL-20-TAN',
    product: { _id: 'p1', name: 'Heritage Leather' },
    option: 'Tan · 20mm',
    price: 249900,
    stock: 3,
    lowStockThreshold: 5,
    isLowStock: true,
    isActive: true,
  }

  beforeEach(() => adminInventoryApi.list.mockReturnValue(envelope([ROW, { ...ROW, variantId: 'v2', sku: 'X-0', stock: 0 }], page(2))))

  it('lists stock lowest first and keeps the low-stock filter in the URL', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/inventory?lowStock=true')

    expect(await screen.findByText('3 · low')).toBeInTheDocument()
    expect(screen.getByText('0 · sold out')).toBeInTheDocument()
    expect(adminInventoryApi.list).toHaveBeenCalledWith(expect.objectContaining({ lowStock: 'true' }))
    expect(screen.getByRole('switch', { name: 'Low stock only' })).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('switch', { name: 'Low stock only' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin\/inventory$/)
  })

  it('receives stock with a reason and refuses to go below zero', async () => {
    const user = userEvent.setup()
    adminInventoryApi.adjust.mockReturnValue(envelope({ newStock: 13 }))
    renderAdmin('/admin/inventory')

    await user.click(await screen.findByRole('button', { name: 'Update stock of HFL-20-TAN' }))
    const dialog = screen.getByRole('dialog', { name: 'Update stock' })

    await user.click(within(dialog).getByRole('radio', { name: /Correction: remove/ }))
    await user.type(within(dialog).getByLabelText('Units to remove'), '5')
    await user.click(within(dialog).getByRole('button', { name: 'Update stock' }))
    expect(within(dialog).getByText('Only 3 in stock')).toBeInTheDocument()
    expect(within(dialog).getByText(/Say why the stock changes/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('radio', { name: /Received stock/ }))
    await user.clear(within(dialog).getByLabelText('Units to add'))
    await user.type(within(dialog).getByLabelText('Units to add'), '10')
    expect(within(dialog).getByText('Stock becomes 13')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), 'Supplier delivery')
    await user.click(within(dialog).getByRole('button', { name: 'Update stock' }))

    await waitFor(() =>
      expect(adminInventoryApi.adjust).toHaveBeenCalledWith({ variantId: 'v1', change: 10, type: 'restock', reason: 'Supplier delivery' })
    )
    expect(await screen.findByText('HFL-20-TAN: stock is now 13')).toBeInTheDocument()
  })

  it('records a correction as a signed adjustment', async () => {
    const user = userEvent.setup()
    adminInventoryApi.adjust.mockReturnValue(envelope({ newStock: 1 }))
    renderAdmin('/admin/inventory')

    await user.click(await screen.findByRole('button', { name: 'Update stock of HFL-20-TAN' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: /Correction: remove/ }))
    await user.type(within(dialog).getByLabelText('Units to remove'), '2')
    await user.type(within(dialog).getByLabelText('Reason'), 'Damaged in storage')
    await user.click(within(dialog).getByRole('button', { name: 'Update stock' }))

    await waitFor(() =>
      expect(adminInventoryApi.adjust).toHaveBeenCalledWith({ variantId: 'v1', change: -2, type: 'adjustment', reason: 'Damaged in storage' })
    )
  })

  it('shows the stock history with orders and who made each change', async () => {
    const user = userEvent.setup()
    adminInventoryApi.history.mockReturnValue(
      envelope(
        [
          { _id: 'h2', createdAt: '2026-09-30T08:00:00.000Z', type: 'sale', quantity: -2, previousStock: 5, newStock: 3, referenceId: { _id: 'o1', orderNumber: 'WS-260930-0001' }, performedBy: null },
          { _id: 'h1', createdAt: '2026-09-01T08:00:00.000Z', type: 'restock', quantity: 5, previousStock: 0, newStock: 5, reason: 'Opening stock', performedBy: { name: 'Store Admin' } },
        ],
        page(2)
      )
    )
    renderAdmin('/admin/inventory')

    await user.click(await screen.findByRole('button', { name: 'History of HFL-20-TAN' }))
    const dialog = screen.getByRole('dialog', { name: 'Stock history · HFL-20-TAN' })

    expect(await within(dialog).findByRole('link', { name: 'WS-260930-0001' })).toHaveAttribute('href', '/admin/orders/o1')
    expect(within(dialog).getByText('-2')).toBeInTheDocument()
    expect(within(dialog).getByText('+5')).toBeInTheDocument()
    expect(within(dialog).getByText('Opening stock')).toBeInTheDocument()
    expect(within(dialog).getByText('Checkout')).toBeInTheDocument()
  })
})

const customer = (overrides = {}) => ({
  _id: 'u1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'customer',
  isActive: true,
  orderCount: 3,
  totalSpent: 519500,
  lastOrderAt: '2026-09-29T08:00:00.000Z',
  createdAt: '2026-08-01T08:00:00.000Z',
  ...overrides,
})

describe('CustomersPage', () => {
  it('lists accounts with orders and spend, with filters in the URL', async () => {
    const user = userEvent.setup()
    adminUserApi.list.mockReturnValue(envelope([customer(), customer({ _id: 'admin1', name: 'Store Admin', role: 'admin', orderCount: 0, totalSpent: 0, lastOrderAt: null })], page(2)))
    renderAdmin('/admin/customers')

    const link = await screen.findByRole('link', { name: 'Asha Rao' })
    expect(link).toHaveAttribute('href', '/admin/customers/u1')
    expect(screen.getByText('₹5,195')).toBeInTheDocument()
    expect(screen.getByText('Admin', { selector: 'span' })).toBeInTheDocument()

    // "Staff" lists every staff role (D45).
    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'staff')
    await waitFor(() => expect(adminUserApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'staff' })))
    expect(screen.getByTestId('location')).toHaveTextContent('role=staff')
  })

  it('creates an account after checking the form', async () => {
    const user = userEvent.setup()
    adminUserApi.list.mockReturnValue(envelope([], page(0)))
    adminUserApi.create
      .mockRejectedValueOnce(new ApiError('An account with this email already exists', 409))
      .mockReturnValueOnce(envelope({ user: customer({ _id: 'u9', name: 'New Staff', role: 'admin' }) }))
    renderAdmin('/admin/customers')

    await user.click(await screen.findByRole('button', { name: 'Add account' }))
    const dialog = screen.getByRole('dialog', { name: 'Add an account' })
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))
    expect(within(dialog).getByText('Enter your email')).toBeInTheDocument()
    expect(within(dialog).getByText('Name must be at least 2 characters')).toBeInTheDocument()
    expect(adminUserApi.create).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Full name'), 'New Staff')
    await user.type(within(dialog).getByLabelText('Email'), 'staff@example.com')
    await user.type(within(dialog).getByLabelText('Temporary password'), 'Staff@12345')
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'admin')
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already exists')

    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))
    await waitFor(() =>
      expect(adminUserApi.create).toHaveBeenLastCalledWith({ name: 'New Staff', email: 'staff@example.com', password: 'Staff@12345', role: 'admin' })
    )
    expect(await screen.findByText("New Staff's account created")).toBeInTheDocument()
  })
})

describe('CustomerDetailPage', () => {
  beforeEach(() => {
    orderApi.list.mockReturnValue(
      envelope(
        [{ _id: 'o1', orderNumber: 'WS-260929-0001', createdAt: '2026-09-29T08:00:00.000Z', itemCount: 2, paymentMethod: 'cod', orderStatus: 'delivered', total: 479800 }],
        page(1)
      )
    )
  })

  it('shows the account, its numbers and orders, and asks before deactivating', async () => {
    const user = userEvent.setup()
    adminUserApi.get.mockReturnValue(envelope({ user: customer() }))
    adminUserApi.setStatus.mockReturnValue(envelope({ user: customer({ isActive: false }) }))
    renderAdmin('/admin/customers/u1')

    expect(await screen.findByRole('heading', { name: /Asha Rao/ })).toBeInTheDocument()
    expect(screen.getByText('₹5,195')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'WS-260929-0001' })).toHaveAttribute('href', '/admin/orders/o1')
    expect(orderApi.list).toHaveBeenCalledWith({ userId: 'u1', page: 1, limit: 10 })

    await user.click(screen.getByRole('button', { name: 'Deactivate account' }))
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Asha Rao?' })
    expect(dialog).toHaveTextContent('signed out on every device')
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    await waitFor(() => expect(adminUserApi.setStatus).toHaveBeenCalledWith('u1', false))
    expect(await screen.findByRole('button', { name: 'Activate account' })).toBeInTheDocument()
  })

  it('makes a customer staff, but never lets admins demote or deactivate themselves', async () => {
    const user = userEvent.setup()
    adminUserApi.get.mockReturnValue(envelope({ user: customer({ _id: 'admin1', name: 'Store Admin', email: ME.email, role: 'admin' }) }))
    renderAdmin('/admin/customers/admin1')

    expect(await screen.findByRole('heading', { name: /Store Admin/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate account' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const role = within(screen.getByRole('dialog')).getByLabelText('Role')
    expect(role).toBeDisabled()
    expect(screen.getByText('You cannot remove your own staff access.')).toBeInTheDocument()
  })

  it('saves a new role for someone else', async () => {
    const user = userEvent.setup()
    adminUserApi.get.mockReturnValue(envelope({ user: customer() }))
    adminUserApi.update.mockReturnValue(envelope({ user: customer({ role: 'support' }) }))
    renderAdmin('/admin/customers/u1')

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Asha Rao' })
    expect(within(dialog).queryByLabelText('Email')).not.toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'support')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(adminUserApi.update).toHaveBeenCalledWith('u1', { name: 'Asha Rao', role: 'support' }))
    expect(await screen.findByText('Support')).toBeInTheDocument()
  })
})

describe('CouponsPage', () => {
  const now = Date.now()
  const iso = (offsetDays) => new Date(now + offsetDays * 86400000).toISOString()
  const coupon = (overrides) => ({
    _id: overrides.code,
    description: '',
    discountType: 'percentage',
    discountValue: 10,
    maximumDiscount: null,
    minimumOrderValue: 0,
    usageLimit: null,
    perUserLimit: null,
    usedCount: 0,
    startAt: null,
    endAt: null,
    isActive: true,
    ...overrides,
  })

  beforeEach(() => {
    adminCouponApi.list.mockReturnValue(
      envelope(
        [
          coupon({ code: 'WELCOME10', maximumDiscount: 30000, perUserLimit: 1 }),
          coupon({ code: 'FLAT200', discountType: 'fixed', discountValue: 20000, minimumOrderValue: 149900 }),
          coupon({ code: 'OLD', endAt: iso(-1) }),
          coupon({ code: 'SOON', startAt: iso(2) }),
          coupon({ code: 'GONE', usageLimit: 5, usedCount: 5 }),
        ],
        page(5)
      )
    )
  })

  it('shows each discount in words and where it is in its life', async () => {
    renderAdmin('/admin/coupons')

    const code = { selector: '.font-mono' }
    await within(await screen.findByRole('table', { name: 'Coupons' })).findByText('WELCOME10', code)
    const rowFor = (name) => within(screen.getByRole('table', { name: 'Coupons' })).getByText(name, code).closest('tr')

    expect(within(rowFor('WELCOME10')).getByText('10% off, up to ₹300')).toBeInTheDocument()
    expect(within(rowFor('WELCOME10')).getByText('1 per customer')).toBeInTheDocument()
    expect(within(rowFor('FLAT200')).getByText('₹200 off')).toBeInTheDocument()
    expect(within(rowFor('FLAT200')).getByText('on orders from ₹1,499')).toBeInTheDocument()
    expect(within(rowFor('WELCOME10')).getByText('Running')).toBeInTheDocument()
    expect(within(rowFor('OLD')).getByText('Expired')).toBeInTheDocument()
    expect(within(rowFor('SOON')).getByText('Scheduled')).toBeInTheDocument()
    expect(within(rowFor('GONE')).getByText('Used up')).toBeInTheDocument()
    expect(within(rowFor('GONE')).getByText('5 of 5')).toBeInTheDocument()
  })

  it('creates a percentage coupon, sending money in paise', async () => {
    const user = userEvent.setup()
    adminCouponApi.create.mockReturnValue(envelope({ code: 'DIWALI25' }))
    renderAdmin('/admin/coupons')

    await user.click(await screen.findByRole('button', { name: 'New coupon' }))
    const dialog = screen.getByRole('dialog', { name: 'New coupon' })
    await user.type(within(dialog).getByLabelText('Code'), 'diwali25')
    expect(within(dialog).getByLabelText('Code')).toHaveValue('DIWALI25')
    await user.type(within(dialog).getByLabelText('Percent off'), '150')
    await user.click(within(dialog).getByRole('button', { name: 'Create coupon' }))
    expect(within(dialog).getByText('A whole percent from 1 to 100')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Percent off'))
    await user.type(within(dialog).getByLabelText('Percent off'), '25')
    await user.type(within(dialog).getByLabelText('Most it can take off (₹, optional)'), '500')
    await user.type(within(dialog).getByLabelText('Minimum order (₹, optional)'), '2,499')
    await user.type(within(dialog).getByLabelText('Total uses (optional)'), '100')
    await user.click(within(dialog).getByRole('button', { name: 'Create coupon' }))

    await waitFor(() =>
      expect(adminCouponApi.create).toHaveBeenCalledWith({
        code: 'DIWALI25',
        description: '',
        discountType: 'percentage',
        appliesTo: 'straps',
        discountValue: 25,
        maximumDiscount: 50000,
        minimumOrderValue: 249900,
        usageLimit: 100,
        perUserLimit: null,
        startAt: null,
        endAt: null,
        isActive: true,
        showOnSite: false,
      })
    )
    expect(await screen.findByText('DIWALI25 created')).toBeInTheDocument()
  })

  it('creates a fixed-amount coupon and checks the dates', async () => {
    const user = userEvent.setup()
    adminCouponApi.create.mockReturnValue(envelope({ code: 'FLAT100' }))
    renderAdmin('/admin/coupons')

    await user.click(await screen.findByRole('button', { name: 'New coupon' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Code'), 'FLAT100')
    await user.selectOptions(within(dialog).getByLabelText('Discount'), 'fixed')
    expect(within(dialog).queryByLabelText('Most it can take off (₹, optional)')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Amount off (₹)'), '100')
    await user.type(within(dialog).getByLabelText('Starts (optional)'), '2026-10-10T10:00')
    await user.type(within(dialog).getByLabelText('Ends (optional)'), '2026-10-01T10:00')
    await user.click(within(dialog).getByRole('button', { name: 'Create coupon' }))
    expect(within(dialog).getByText('The end must be after the start')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Ends (optional)'))
    await user.type(within(dialog).getByLabelText('Ends (optional)'), '2026-10-20T23:59')
    await user.click(within(dialog).getByRole('button', { name: 'Create coupon' }))

    await waitFor(() => expect(adminCouponApi.create).toHaveBeenCalled())
    const payload = adminCouponApi.create.mock.calls[0][0]
    expect(payload).toMatchObject({ discountType: 'fixed', discountValue: 10000, maximumDiscount: null })
    expect(new Date(payload.startAt).getTime()).toBe(new Date('2026-10-10T10:00').getTime())
  })

  it('asks before turning a coupon off', async () => {
    const user = userEvent.setup()
    adminCouponApi.setStatus.mockReturnValue(envelope({}))
    renderAdmin('/admin/coupons')

    await user.click(await screen.findByRole('button', { name: 'Turn off WELCOME10' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Turn off WELCOME10?' })).getByRole('button', { name: 'Turn off' }))

    await waitFor(() => expect(adminCouponApi.setStatus).toHaveBeenCalledWith('WELCOME10', false))
  })
})
