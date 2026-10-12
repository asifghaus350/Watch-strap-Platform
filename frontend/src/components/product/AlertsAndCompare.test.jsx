import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, productApi, stockAlertApi } from '../../api/endpoints'
import { clearCompare, reloadCompare } from '../../hooks/useCompare'
import ComparePage from '../../pages/customer/ComparePage'
import { envelope, renderWithProviders } from '../../test/render'
import BackInStock from './BackInStock'
import CompareBar from './CompareBar'
import MyStockAlerts from './MyStockAlerts'
import ProductCard from './ProductCard'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  productApi: { bySlug: vi.fn() },
  stockAlertApi: { create: vi.fn(), mine: vi.fn(), cancel: vi.fn() },
}))

const card = (n) => ({ _id: `p${n}`, slug: `strap-${n}`, name: `Strap ${n}`, image: '', fromPrice: 199900, inStock: true })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  act(() => clearCompare())
})

describe('back in stock', () => {
  it('asks a guest for an email, then confirms', async () => {
    const user = userEvent.setup()
    stockAlertApi.create.mockResolvedValue({ success: true, message: 'We will email reader@example.com when it is back in stock', data: {} })
    renderWithProviders(<BackInStock variantId="v1" />)

    await user.click(screen.getByRole('button', { name: 'Email me when it is back' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address')
    await user.type(screen.getByLabelText('Your email'), 'reader@example.com')
    await user.click(screen.getByRole('button', { name: 'Email me when it is back' }))

    expect(await screen.findByText('We will email reader@example.com when it is back in stock')).toBeInTheDocument()
    expect(stockAlertApi.create).toHaveBeenCalledWith('v1', 'reader@example.com')
  })

  it('needs one click from a signed-in customer with an email', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com' } }))
    stockAlertApi.create.mockRejectedValue(new ApiError('This strap is in stock. You can order it now.', 400))
    renderWithProviders(<BackInStock variantId="v1" />)

    expect(await screen.findByText('We will email asha@example.com once when it is back.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Your email')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Email me when it is back' }))
    expect(stockAlertApi.create).toHaveBeenCalledWith('v1', undefined)
    expect(await screen.findByRole('alert')).toHaveTextContent('This strap is in stock')
  })

  it('lists the customer alerts and stops one', async () => {
    const user = userEvent.setup()
    stockAlertApi.mine.mockReturnValue(
      envelope([
        { _id: 'a1', status: 'waiting', email: 'asha@example.com', createdAt: '2026-10-01', variant: { _id: 'v1', name: 'Heritage · Tan · 20mm', inStock: false }, product: { slug: 'heritage' } },
        { _id: 'a2', status: 'sent', email: 'asha@example.com', createdAt: '2026-09-01', notifiedAt: '2026-09-10', variant: { _id: 'v2', name: 'Tropic · 22mm', inStock: true }, product: { slug: 'tropic' } },
      ])
    )
    stockAlertApi.cancel.mockReturnValue(envelope({}))
    renderWithProviders(<MyStockAlerts />)

    expect(await screen.findByRole('link', { name: 'Heritage · Tan · 20mm' })).toHaveAttribute('href', '/products/heritage?variant=v1')
    expect(screen.getByText('Back in stock')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Stop waiting for Heritage · Tan · 20mm' }))
    await waitFor(() => expect(stockAlertApi.cancel).toHaveBeenCalledWith('a1'))
  })
})

it('shows when the alerts cannot be loaded, with a retry', async () => {
  stockAlertApi.mine.mockRejectedValue(new ApiError('Server error', 500))
  renderWithProviders(<MyStockAlerts />)

  expect(await screen.findByRole('heading', { name: 'Back-in-stock alerts' })).toBeInTheDocument()
  expect(await screen.findByText('Server error')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

describe('compare straps', () => {
  it('picks straps from cards, up to four, and shows the compare bar', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <>
        {[1, 2, 3, 4, 5].map((n) => (
          <ProductCard key={n} product={card(n)} />
        ))}
        <CompareBar />
      </>
    )

    for (const n of [1, 2, 3, 4]) await user.click(screen.getByRole('button', { name: `Compare Strap ${n}` }))
    expect(screen.getByRole('button', { name: 'Remove Strap 1 from compare' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('4 of 4 straps picked')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Straps to compare' })).getByRole('link', { name: 'Compare' })).toHaveAttribute('href', '/compare')

    await user.click(screen.getByRole('button', { name: 'Compare Strap 5' }))
    expect(await screen.findByText('You can compare up to 4 straps. Remove one first.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove Strap 1 from compare' }))
    expect(screen.getByText('3 of 4 straps picked')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear the comparison' }))
    expect(screen.queryByText(/straps picked/)).not.toBeInTheDocument()
  })

  it('shows the picked straps side by side and drops one that no longer exists', async () => {
    const user = userEvent.setup()
    localStorage.setItem(
      'ws_compare',
      JSON.stringify([
        { _id: 'p1', slug: 'heritage', name: 'Heritage' },
        { _id: 'p2', slug: 'tropic', name: 'Tropic' },
        { _id: 'p3', slug: 'gone', name: 'Gone' },
      ])
    )
    act(() => reloadCompare())
    productApi.bySlug.mockImplementation((slug) => {
      if (slug === 'gone') return Promise.reject(new ApiError('Product not found', 404))
      const leather = slug === 'heritage'
      return envelope({
        _id: leather ? 'p1' : 'p2',
        slug,
        name: leather ? 'Heritage Leather' : 'Tropic Rubber',
        images: [],
        ratingAvg: 4.5,
        ratingCount: leather ? 2 : 0,
        categoryIds: [{ type: 'strapType', name: leather ? 'Leather' : 'Rubber' }],
        variants: [
          { _id: 'v1', price: leather ? 249900 : 179900, stock: 3, materialId: { name: leather ? 'Full-grain leather' : 'FKM rubber' }, colorId: { name: 'Tan' }, lugWidthId: { label: '20mm' }, fitting: 'standard', thickness: 4 },
          { _id: 'v2', price: leather ? 269900 : 179900, stock: 0, materialId: { name: leather ? 'Full-grain leather' : 'FKM rubber' }, colorId: { name: 'Black' }, lugWidthId: { label: '22mm' }, fitting: 'standard', thickness: 5 },
        ],
      })
    })
    renderWithProviders(<ComparePage />)

    const table = await screen.findByRole('table', { name: 'Straps compared' })
    await within(table).findByText('Tropic Rubber')
    const row = (label) => within(table).getByRole('rowheader', { name: label }).closest('tr')
    expect(row('Price')).toHaveTextContent('₹2,499 – ₹2,699')
    expect(row('Price')).toHaveTextContent('₹1,799')
    expect(row('Material')).toHaveTextContent('Full-grain leather')
    expect(row('Sizes')).toHaveTextContent('20mm, 22mm')
    expect(row('Thickness')).toHaveTextContent('4–5 mm')
    expect(row('In stock')).toHaveTextContent('1 of 2 options')
    expect(within(table).queryByText('Gone')).not.toBeInTheDocument()

    await user.click(within(table).getByRole('button', { name: 'Remove Tropic' }))
    await waitFor(() => expect(within(table).queryByText('Tropic Rubber')).not.toBeInTheDocument())
  })

  it('explains an empty comparison', () => {
    renderWithProviders(<ComparePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Compare straps' })).toBeInTheDocument()
    expect(screen.getByText('Nothing to compare yet')).toBeInTheDocument()
  })
})
