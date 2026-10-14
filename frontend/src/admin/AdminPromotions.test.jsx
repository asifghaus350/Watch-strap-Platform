import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminCatalogApi, adminPromotionApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import PromotionsPage from './pages/PromotionsPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: { list: vi.fn() },
  adminPromotionApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), variantBySku: vi.fn() },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const renderAdmin = () =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/promotions" element={<PromotionsPage />} />
      </Route>
    </Routes>,
    { url: '/admin/promotions', path: '*' }
  )

const promotion = (overrides) => ({
  _id: 'pr1',
  name: 'Pair deal',
  title: 'Buy 2 straps, get 20% off the second',
  type: 'second_item_discount',
  percentOff: 20,
  minSubtotal: 0,
  scope: { categoryIds: [], collectionIds: [], productIds: [] },
  isActive: true,
  priority: 10,
  startAt: null,
  endAt: null,
  state: 'live',
  usage: { orders: 3, discount: 149700 },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
  adminCatalogApi.list.mockImplementation((resource) =>
    envelope(
      resource === 'categories'
        ? [
            { _id: 'c1', name: 'Nylon Straps', type: 'strapType', isActive: true },
            { _id: 'c2', name: 'Old Straps', type: 'strapType', isActive: false },
          ]
        : [{ _id: 'col1', name: 'Outdoor', isActive: true }]
    )
  )
  adminPromotionApi.list.mockReturnValue(
    envelope(
      [
        promotion(),
        promotion({
          _id: 'pr2',
          name: 'Gift over 4,999',
          title: 'Free Petite Nylon Loop',
          type: 'free_gift',
          percentOff: null,
          minSubtotal: 499900,
          giftVariantId: { _id: 'v9', sku: 'PNL-16-BLACK', productId: { name: 'Petite Nylon Loop' } },
          state: 'scheduled',
          usage: { orders: 0, discount: 0 },
          usageLimit: 20,
          usedCount: 20,
        }),
      ],
      { page: 1, limit: 20, total: 2, totalPages: 1 }
    )
  )
})

describe('PromotionsPage', () => {
  it('lists offers with their deal, usage and state', async () => {
    renderAdmin()

    await screen.findByRole('button', { name: 'Edit Pair deal' })
    const [, pair, gift] = within(screen.getByRole('table', { name: 'Promotions' })).getAllByRole('row')
    expect(pair).toHaveTextContent('20% off the second strap')
    expect(pair).toHaveTextContent('3 orders')
    expect(pair).toHaveTextContent('₹1,497 off')
    expect(pair).toHaveTextContent('Live')
    expect(gift).toHaveTextContent('Used up')
    expect(gift).toHaveTextContent('Free Petite Nylon Loop (PNL-16-BLACK)')
    expect(gift).toHaveTextContent('over ₹4,999')
    expect(gift).toHaveTextContent('Scheduled')
  })

  it('checks the form for the chosen type and sends amounts in paise', async () => {
    const user = userEvent.setup()
    adminPromotionApi.create.mockImplementation((body) => envelope({ ...promotion(), ...body, _id: 'new' }))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'New offer' }))
    const dialog = screen.getByRole('dialog', { name: 'New offer' })
    await user.selectOptions(within(dialog).getByLabelText('Type of offer'), 'bundle')
    expect(within(dialog).getByText('Every group of N straps costs one fixed price.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create offer' }))

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Please fix the highlighted fields.')
    expect(within(dialog).getByText('Give the offer a name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter the bundle price')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Name (admin only)'), 'Any 3 nylon')
    await user.type(within(dialog).getByLabelText('What customers see'), 'Any 3 nylon straps for ₹2,999')
    await user.type(within(dialog).getByLabelText('Bundle price (₹)'), '2,999')
    await user.type(within(dialog).getByLabelText('Minimum spend (₹, optional)'), '1000')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Nylon Straps' }))
    await user.type(within(dialog).getByLabelText('Total uses (optional)'), '50')
    await user.type(within(dialog).getByLabelText('Uses per customer (optional)'), '1')
    expect(within(dialog).queryByRole('checkbox', { name: 'Old Straps' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create offer' }))

    await waitFor(() => expect(adminPromotionApi.create).toHaveBeenCalled())
    expect(adminPromotionApi.create.mock.calls[0][0]).toMatchObject({
      name: 'Any 3 nylon',
      type: 'bundle',
      bundleSize: 3,
      bundlePrice: 299900,
      minSubtotal: 100000,
      percentOff: null,
      giftVariantId: null,
      scope: { categoryIds: ['c1'], collectionIds: [], productIds: [] },
      priority: 10,
      usageLimit: 50,
      perCustomerLimit: 1,
      isActive: true,
    })
    expect(await screen.findByText('Any 3 nylon created')).toBeInTheDocument()
  })

  it('finds the gift by SKU for a free-gift offer', async () => {
    const user = userEvent.setup()
    adminPromotionApi.variantBySku.mockImplementation((sku) =>
      sku === 'PNL-16-BLACK'
        ? envelope({ _id: 'v9', sku, stock: 12, productId: { name: 'Petite Nylon Loop' } })
        : Promise.reject(new ApiError('Product variant not found', 404))
    )
    adminPromotionApi.create.mockImplementation((body) => envelope({ ...promotion(), ...body }))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'New offer' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Type of offer'), 'free_gift')
    await user.type(within(dialog).getByLabelText('Name (admin only)'), 'Gift')
    await user.type(within(dialog).getByLabelText('What customers see'), 'Free strap')
    await user.click(within(dialog).getByRole('button', { name: 'Create offer' }))
    expect(within(dialog).getByText('Find the gift by its SKU')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Gift SKU'), 'nope')
    await user.click(within(dialog).getByRole('button', { name: 'Find' }))
    expect(await within(dialog).findByText('No variant with that SKU')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Gift SKU'))
    await user.type(within(dialog).getByLabelText('Gift SKU'), 'pnl-16-black')
    await user.click(within(dialog).getByRole('button', { name: 'Find' }))
    expect(await within(dialog).findByText('Gift: Petite Nylon Loop (PNL-16-BLACK), 12 in stock')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Create offer' }))
    await waitFor(() => expect(adminPromotionApi.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'free_gift', giftVariantId: 'v9' })))
  })

  it('turns an offer off after confirming', async () => {
    const user = userEvent.setup()
    adminPromotionApi.setStatus.mockReturnValue(envelope(promotion({ isActive: false, state: 'off' })))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'Turn off Pair deal' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Turn off Pair deal?' })).getByRole('button', { name: 'Turn off' }))

    await waitFor(() => expect(adminPromotionApi.setStatus).toHaveBeenCalledWith('pr1', false))
    expect(await screen.findByText('Pair deal turned off')).toBeInTheDocument()
  })
})
