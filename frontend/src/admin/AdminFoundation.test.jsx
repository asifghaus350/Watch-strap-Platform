import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { authApi } from '../api/endpoints'
import { LoginPage } from '../pages/customer/AuthPages'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import AdminApp from './AdminApp'
import DataTable from './components/DataTable'
import { SearchInput } from './components/fields'
import { ConfirmDialog } from './components/Modal'
import { useListParams } from './hooks/useListParams'

vi.mock('../api/endpoints', async () => {
  const { dashboardData } = await import('./test/fixtures')
  return {
    authApi: { profile: vi.fn(), logout: vi.fn(), login: vi.fn() },
    cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
    adminApi: { dashboard: vi.fn(() => Promise.resolve({ success: true, data: dashboardData() })) },
    adminCouponApi: { list: vi.fn(() => Promise.resolve({ success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } })) },
    orderApi: { list: vi.fn(() => Promise.resolve({ success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } })) },
  }
})

const ADMIN = { name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }
const CUSTOMER = { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' }

const signIn = (user) => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user }))
}

const Admin = () => (
  <Routes>
    <Route element={<AdminRoute />}>
      <Route path="admin/*" element={<AdminApp />} />
    </Route>
  </Routes>
)

// Mounted on every path, like <App />: the inner routes pick /admin/*.
const renderAdmin = (url = '/admin') => renderWithProviders(<Admin />, { url, path: '*' })

beforeEach(() => vi.clearAllMocks())

describe('admin access', () => {
  it('sends visitors to sign in', async () => {
    renderAdmin('/admin/orders')

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/login$/))
  })

  it('shows customers a 403 page instead of the panel', async () => {
    signIn(CUSTOMER)
    renderAdmin()

    expect(await screen.findByRole('heading', { name: 'This area is for store staff' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('shows support staff only their screens (D45)', async () => {
    signIn({ name: 'Neha Singh', email: 'support@watchstrap.local', role: 'support' })
    renderAdmin()

    expect(await screen.findByRole('heading', { name: 'Welcome, Neha' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Admin' })
    const links = within(nav).getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(['Dashboard', 'Orders', 'Returns', 'Customers', 'Reviews', 'Support requests', 'Customer gallery', 'Sign-in security'])
    expect(screen.queryByRole('link', { name: 'Sales reports' })).not.toBeInTheDocument()
    expect(screen.getAllByText(/Support · support@watchstrap.local/).length).toBeGreaterThan(0)
  })

  it('shows operations staff a no-access page for a screen outside their role', async () => {
    signIn({ name: 'Ravi Kumar', email: 'ops@watchstrap.local', role: 'operations' })
    renderAdmin('/admin/coupons')

    expect(await screen.findByRole('heading', { name: 'This screen is not part of your role' })).toBeInTheDocument()
    const links = within(screen.getByRole('navigation', { name: 'Admin' }))
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(links).toEqual(['Dashboard', 'Orders', 'Returns', 'Sets', 'Products', 'Inventory', 'Catalog settings', 'Watches', 'Watch brands', 'Promo tiles', 'Watch models', 'Compatibility', 'Sign-in security'])
  })

  it('lets admins in and moves between screens with the sidebar', async () => {
    const user = userEvent.setup()
    signIn(ADMIN)
    renderAdmin()

    expect(await screen.findByRole('heading', { name: 'Welcome, Store' })).toBeInTheDocument()
    const nav = screen.getAllByRole('navigation', { name: 'Admin' })[0]
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    await user.click(within(nav).getByRole('link', { name: 'Coupons' }))
    expect(await screen.findByRole('heading', { name: 'Coupons' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Coupons' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows a not-found page for an unknown admin address', async () => {
    signIn(ADMIN)
    renderAdmin('/admin/nothing-here')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('opens and closes the phone menu', async () => {
    const user = userEvent.setup()
    signIn(ADMIN)
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'Open admin menu' }))
    const menu = screen.getByRole('dialog', { name: 'Admin menu' })
    await user.click(within(menu).getByRole('link', { name: 'Orders' }))

    expect(screen.queryByRole('dialog', { name: 'Admin menu' })).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/orders')
  })

  it('takes an admin who signs in to the admin panel', async () => {
    const user = userEvent.setup()
    authApi.login.mockReturnValue(envelope({ user: ADMIN, token: 'jwt' }))
    renderWithProviders(<LoginPage />, { url: '/login', path: '/login' })

    await user.type(screen.getByLabelText('Email'), ADMIN.email)
    await user.type(screen.getByLabelText('Password'), 'Admin@12345')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin$/))
  })
})

const COLUMNS = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'stock', header: 'Stock', sortable: true, align: 'right' },
  { key: 'status', header: 'Status', render: (row) => (row.active ? 'On' : 'Off') },
]

const ROWS = [
  { _id: 'a', name: 'Heritage', stock: 4, active: true },
  { _id: 'b', name: 'Diver', stock: 0, active: false },
]

/** A table wired to URL state, as the admin list screens use it. */
function ListHarness({ meta = { page: 1, limit: 2, total: 5, totalPages: 3 } }) {
  const list = useListParams({ sort: '-stock' })
  return (
    <DataTable
      caption="Straps"
      columns={COLUMNS}
      rows={ROWS}
      sort={list.sort}
      onSort={list.toggleSort}
      meta={{ ...meta, page: list.page }}
      onPageChange={list.setPage}
    />
  )
}

describe('DataTable with URL list state', () => {
  it('renders rows and custom cells', () => {
    renderWithProviders(<ListHarness />, { url: '/admin/list', path: '/admin/list' })

    const rows = within(screen.getByRole('table', { name: 'Straps' })).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[2]).getByText('Off')).toBeInTheDocument()
    expect(screen.getByText('Showing 1–2 of 5')).toBeInTheDocument()
  })

  it('marks the default sort and toggles a column between ascending and descending', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ListHarness />, { url: '/admin/list', path: '/admin/list' })

    expect(screen.getByRole('columnheader', { name: /Stock/ })).toHaveAttribute('aria-sort', 'descending')

    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/list?sort=name')
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending')

    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/list?sort=-name')
  })

  it('pages through results and starts again from page 1 when the sort changes', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ListHarness />, { url: '/admin/list', path: '/admin/list' })

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/list?page=3')
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Stock' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/list?sort=stock')
  })

  it('shows loading, empty and error states', async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    const { rerender } = renderWithProviders(<DataTable columns={COLUMNS} rows={[]} isLoading />)
    expect(screen.queryByText('Heritage')).not.toBeInTheDocument()

    rerender(<DataTable columns={COLUMNS} rows={[]} empty={{ title: 'No straps yet' }} />)
    expect(screen.getByText('No straps yet')).toBeInTheDocument()

    rerender(<DataTable columns={COLUMNS} rows={[]} error={new ApiError('Server is down', 500)} onRetry={retry} />)
    expect(screen.getByText('Server is down')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })
})

function DialogHarness({ onConfirm }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Deactivate
      </button>
      <ConfirmDialog
        open={open}
        title="Deactivate this strap?"
        message="Customers will no longer see it."
        confirmLabel="Deactivate strap"
        onConfirm={onConfirm}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

describe('ConfirmDialog', () => {
  it('traps focus on the confirm button, closes on Escape and returns focus', async () => {
    const user = userEvent.setup()
    renderWithProviders(<DialogHarness onConfirm={vi.fn()} />)

    const opener = screen.getByRole('button', { name: 'Deactivate' })
    await user.click(opener)
    expect(screen.getByRole('dialog', { name: 'Deactivate this strap?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deactivate strap' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('shows a failed action inside the dialog and closes after a successful one', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn().mockRejectedValueOnce(new ApiError('Strap is in an open order', 409)).mockResolvedValueOnce()
    renderWithProviders(<DialogHarness onConfirm={onConfirm} />)

    await user.click(screen.getByRole('button', { name: 'Deactivate' }))
    await user.click(screen.getByRole('button', { name: 'Deactivate strap' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Strap is in an open order')

    await user.click(screen.getByRole('button', { name: 'Deactivate strap' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onConfirm).toHaveBeenCalledTimes(2)
  })
})

describe('SearchInput', () => {
  it('reports the trimmed text once typing pauses', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(<SearchInput value="" onChange={onChange} delay={50} label="Search straps" />)

    await user.type(screen.getByRole('searchbox', { name: 'Search straps' }), ' tan ')

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('tan'))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
