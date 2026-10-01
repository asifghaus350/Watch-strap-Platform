import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminCatalogApi, adminCompatibilityApi, adminWatchApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import { targetsFrom } from './mappingTargets'
import CompatibilityPage from './pages/CompatibilityPage'
import WatchesPage from './pages/WatchesPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: { list: vi.fn(), products: vi.fn(), product: vi.fn() },
  adminWatchApi: {
    brands: vi.fn(),
    series: vi.fn(),
    models: vi.fn(),
    sizes: vi.fn(),
    createBrand: vi.fn(),
    createSeries: vi.fn(),
    createModel: vi.fn(),
    createSize: vi.fn(),
    update: vi.fn(),
    setStatus: vi.fn(),
  },
  adminCompatibilityApi: { list: vi.fn(), createBulk: vi.fn(), update: vi.fn(), deactivate: vi.fn() },
}))

const BRANDS = [
  { _id: 'apple', name: 'Apple', slug: 'apple', type: 'smart', compatibilityMode: 'explicit', isActive: true },
  { _id: 'garmin', name: 'Garmin', slug: 'garmin', type: 'smart', compatibilityMode: 'explicit', isActive: true },
  { _id: 'seiko', name: 'Seiko', slug: 'seiko', type: 'traditional', compatibilityMode: 'lugWidth', isActive: true },
]
const SERIES = {
  apple: [
    { _id: 's9', name: 'Series 9', slug: 'series-9', isActive: true },
    { _id: 'ultra', name: 'Ultra', slug: 'ultra', isActive: true },
  ],
  seiko: [{ _id: 'presage', name: 'Presage', slug: 'presage', isActive: true }],
}
const MODELS = {
  s9: [{ _id: 'm-s9', name: 'Series 9', slug: 'series-9', isActive: true }],
  ultra: [{ _id: 'm-u2', name: 'Ultra 2', slug: 'ultra-2', isActive: true }],
  presage: [{ _id: 'cocktail', name: 'Cocktail Time', slug: 'cocktail-time', isActive: true }],
}
const SIZES = {
  'm-s9': [
    { _id: 'z41', label: '41mm', lugWidthId: null, isActive: true },
    { _id: 'z45', label: '45mm', lugWidthId: null, isActive: true },
  ],
  cocktail: [
    { _id: 'z405', label: '40.5mm', lugWidthId: { _id: 'l20', label: '20mm' }, dimensions: '40.5 x 11.8 mm', isActive: true },
    { _id: 'z38', label: '38mm', lugWidthId: null, isActive: true },
  ],
}

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/watches" element={<WatchesPage />} />
        <Route path="admin/compatibility" element={<CompatibilityPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' } }))
  adminWatchApi.brands.mockReturnValue(envelope(BRANDS))
  adminWatchApi.series.mockImplementation((id) => envelope(SERIES[id] || []))
  adminWatchApi.models.mockImplementation((id) => envelope(MODELS[id] || []))
  adminWatchApi.sizes.mockImplementation((id) => envelope(SIZES[id] || []))
  adminCatalogApi.list.mockReturnValue(envelope([{ _id: 'l20', label: '20mm', isActive: true }]))
})

describe('targetsFrom', () => {
  it('sends the highest ticked level and nothing under it', () => {
    expect(targetsFrom(new Set(['brand', 'series:s9']))).toEqual([{}])
    expect(
      targetsFrom(new Set(['series:s9', 'model:s9:m-s9', 'model:ultra:m-u2', 'size:ultra:m-u2:z1', 'size:x:m-x:z2']))
    ).toEqual([
      { watchSeriesId: 's9' },
      { watchSeriesId: 'ultra', watchModelId: 'm-u2' },
      { watchSeriesId: 'x', watchModelId: 'm-x', watchSizeId: 'z2' },
    ])
  })
})

describe('WatchesPage', () => {
  it('walks brand → series → model → size, keeping the choice in the URL', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/watches')

    const brands = await screen.findByRole('region', { name: 'Brands' })
    expect((await within(brands).findAllByText('Smartwatch · mapped straps')).length).toBe(2)
    expect(screen.getByText('Choose a brand to see its series.')).toBeInTheDocument()

    await user.click(within(brands).getByRole('button', { name: /^Seiko/ }))
    expect(await screen.findByText('Matched by lug width')).toBeInTheDocument()
    await user.click(within(screen.getByRole('region', { name: 'Series' })).getByRole('button', { name: /^Presage/ }))
    await user.click(await within(screen.getByRole('region', { name: 'Models' })).findByRole('button', { name: /^Cocktail Time/ }))

    const sizes = screen.getByRole('region', { name: 'Sizes' })
    expect(await within(sizes).findByText('20mm lugs · 40.5 x 11.8 mm')).toBeInTheDocument()
    // A lug-width brand cannot match a size without a lug width.
    expect(within(sizes).getByText('No lug width')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/watches?brand=seiko&series=presage&model=cocktail')
  })

  it('adds a brand whose matching follows its type until changed', async () => {
    const user = userEvent.setup()
    adminWatchApi.createBrand.mockReturnValue(envelope({ _id: 'samsung', name: 'Samsung' }))
    renderAdmin('/admin/watches')

    await user.click(await within(await screen.findByRole('region', { name: 'Brands' })).findByRole('button', { name: 'Add brand' }))
    const dialog = screen.getByRole('dialog', { name: 'Add brand' })
    await user.type(within(dialog).getByLabelText('Name'), 'Samsung Galaxy')
    expect(within(dialog).getByLabelText('Slug')).toHaveValue('samsung-galaxy')
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'smart')
    expect(within(dialog).getByLabelText('How straps are matched')).toHaveValue('explicit')
    await user.selectOptions(within(dialog).getByLabelText('How straps are matched'), 'lugWidth')
    await user.click(within(dialog).getByRole('button', { name: 'Add brand' }))

    await waitFor(() =>
      expect(adminWatchApi.createBrand).toHaveBeenCalledWith({
        name: 'Samsung Galaxy',
        slug: 'samsung-galaxy',
        type: 'smart',
        compatibilityMode: 'lugWidth',
        logo: null,
      })
    )
    expect(await screen.findByText('Samsung added')).toBeInTheDocument()
  })

  it('adds a size under the chosen model with a lug width', async () => {
    const user = userEvent.setup()
    adminWatchApi.createSize.mockReturnValue(envelope({ _id: 'z42', label: '42mm' }))
    renderAdmin('/admin/watches?brand=seiko&series=presage&model=cocktail')

    const sizes = await screen.findByRole('region', { name: 'Sizes' })
    await user.click(within(sizes).getByRole('button', { name: 'Add size' }))
    const dialog = screen.getByRole('dialog', { name: 'Add size' })
    expect(dialog).toHaveTextContent('In Cocktail Time')
    expect(dialog).toHaveTextContent('Seiko is matched by lug width')
    await user.type(within(dialog).getByLabelText('Size'), '42mm')
    await user.selectOptions(within(dialog).getByLabelText('Lug width'), 'l20')
    await user.click(within(dialog).getByRole('button', { name: 'Add size' }))

    await waitFor(() =>
      expect(adminWatchApi.createSize).toHaveBeenCalledWith('cocktail', { label: '42mm', dimensions: null, lugWidthId: 'l20' })
    )
  })

  it('shows a refused change in the form and asks before deactivating', async () => {
    const user = userEvent.setup()
    adminWatchApi.update.mockRejectedValue(
      new ApiError("Deactivate this brand's 12 compatibility mapping(s) before switching it to lug-width matching", 400)
    )
    adminWatchApi.setStatus.mockReturnValue(envelope({}))
    renderAdmin('/admin/watches')

    await user.click(await screen.findByRole('button', { name: 'Edit Apple' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Apple' })
    await user.selectOptions(within(dialog).getByLabelText('How straps are matched'), 'lugWidth')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('12 compatibility mapping(s)')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    const garmin = screen.getByRole('switch', { name: 'Deactivate Garmin' })
    expect(garmin).toHaveAttribute('aria-checked', 'true')
    await user.click(garmin)
    await user.click(within(screen.getByRole('dialog', { name: 'Deactivate Garmin?' })).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(adminWatchApi.setStatus).toHaveBeenCalledWith('watch-brands', 'garmin', false))
  })
})

const mapping = (overrides = {}) => ({
  _id: 'map1',
  isActive: true,
  variantId: { sku: 'AWS-L-BLK', optionLabel: 'Large', isActive: true, productId: { name: 'Sport Rubber' }, colorId: { name: 'Black' } },
  watchBrandId: { name: 'Apple' },
  watchSeriesId: { name: 'Series 9' },
  watchModelId: null,
  watchSizeId: null,
  ...overrides,
})

describe('CompatibilityPage', () => {
  beforeEach(() => {
    adminCompatibilityApi.list.mockReturnValue(
      envelope(
        [mapping(), mapping({ _id: 'map2', watchModelId: { name: 'Series 9' }, watchSizeId: { label: '45mm' } })],
        { page: 1, limit: 20, total: 2, totalPages: 1 }
      )
    )
  })

  it('lists mappings of the first mapped-strap brand in plain words', async () => {
    renderAdmin('/admin/compatibility')

    expect(await screen.findByText('Series 9 › all models')).toBeInTheDocument()
    expect(screen.getByText('Series 9 › Series 9 › 45mm')).toBeInTheDocument()
    expect(adminCompatibilityApi.list).toHaveBeenCalledWith(expect.objectContaining({ watchBrandId: 'apple', isActive: 'true' }))

    // Lug-width brands are not offered here.
    const brandFilter = screen.getByRole('combobox', { name: 'Brand' })
    expect(within(brandFilter).queryByRole('option', { name: 'Seiko' })).not.toBeInTheDocument()
  })

  it('asks before turning a mapping off', async () => {
    const user = userEvent.setup()
    adminCompatibilityApi.deactivate.mockReturnValue(envelope({}))
    renderAdmin('/admin/compatibility')

    await user.click(await screen.findByRole('button', { name: 'Turn off AWS-L-BLK for Series 9 › all models' }))
    const dialog = screen.getByRole('dialog', { name: 'Turn off this mapping?' })
    expect(dialog).toHaveTextContent('Sport Rubber (AWS-L-BLK) will no longer be suggested for Series 9 › all models')
    await user.click(within(dialog).getByRole('button', { name: 'Turn off' }))

    await waitFor(() => expect(adminCompatibilityApi.deactivate).toHaveBeenCalledWith('map1'))
  })

  it('links chosen straps to chosen watches in one request', async () => {
    const user = userEvent.setup()
    adminCatalogApi.products.mockReturnValue(
      envelope([{ _id: 'p1', name: 'Sport Rubber', slug: 'sport-rubber' }], { page: 1, limit: 8, total: 1, totalPages: 1 })
    )
    adminCatalogApi.product.mockReturnValue(
      envelope({
        _id: 'p1',
        name: 'Sport Rubber',
        variants: [
          { _id: 'v-l', sku: 'AWS-L-BLK', optionLabel: 'Large', fitting: 'proprietary', colorId: { name: 'Black' }, isActive: true },
          { _id: 'v-s', sku: 'AWS-S-BLK', optionLabel: 'Small', fitting: 'proprietary', isActive: true },
          { _id: 'v-old', sku: 'OLD', isActive: false },
        ],
      })
    )
    adminCompatibilityApi.createBulk.mockReturnValue(envelope({ createdCount: 1, skippedCount: 1 }))
    renderAdmin('/admin/compatibility')

    await user.click(await screen.findByRole('button', { name: 'Add mappings' }))
    const dialog = screen.getByRole('dialog', { name: 'Add strap mappings' })
    await user.click(await within(dialog).findByRole('button', { name: 'Sport Rubber' }))
    await user.click(await within(dialog).findByRole('checkbox', { name: /AWS-L-BLK/ }))
    expect(within(dialog).queryByRole('checkbox', { name: /OLD/ })).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('checkbox', { name: 'Ultra' }))
    await user.click(within(dialog).getAllByRole('button', { name: 'Pick models' })[0])
    // The Series 9 series holds a model also called Series 9: tick the model.
    await waitFor(() => expect(within(dialog).getAllByRole('checkbox', { name: 'Series 9' })).toHaveLength(2))
    await user.click(within(dialog).getAllByRole('checkbox', { name: 'Series 9' })[1])
    expect(dialog).toHaveTextContent('1 strap × 2 watch groups = 2 mappings')

    await user.click(within(dialog).getByRole('button', { name: 'Add 2 mappings' }))

    await waitFor(() =>
      expect(adminCompatibilityApi.createBulk).toHaveBeenCalledWith([
        { variantId: 'v-l', watchBrandId: 'apple', watchSeriesId: 'ultra' },
        { variantId: 'v-l', watchBrandId: 'apple', watchSeriesId: 's9', watchModelId: 'm-s9' },
      ])
    )
    expect(await screen.findByText('1 added, 1 already existed')).toBeInTheDocument()
  })
})
