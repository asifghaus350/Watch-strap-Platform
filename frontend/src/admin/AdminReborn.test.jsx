import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adminCatalogApi, adminRebornApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import { WatchEditorPage, WatchesAdminPage, WatchMakersPage } from './pages/RebornAdminPages'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: { list: vi.fn(), uploadImages: vi.fn() },
  adminRebornApi: {
    watches: vi.fn(),
    watch: vi.fn(),
    createWatch: vi.fn(),
    updateWatch: vi.fn(),
    setWatchStatus: vi.fn(),
    addVariant: vi.fn(),
    updateVariant: vi.fn(),
    setVariantStatus: vi.fn(),
    makers: vi.fn(),
    createMaker: vi.fn(),
    updateMaker: vi.fn(),
    setMakerStatus: vi.fn(),
  },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }
const MAKERS = [
  { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true, countryOfOrigin: 'India', isActive: true },
  { _id: 'm2', name: 'HMT', slug: 'hmt', isAuthorised: false, countryOfOrigin: 'India', isActive: true },
]

const watch = (overrides = {}) => ({
  _id: 'w1',
  name: 'Titan Neo Splash Blue',
  slug: 'titan-neo-splash-blue',
  description: 'A sporty quartz watch.',
  shortDescription: '',
  images: ['https://example.com/neo.png'],
  condition: 'new',
  isActive: true,
  isFeatured: false,
  isNewArrival: false,
  watch: { makerId: { _id: 'm1', name: 'Titan' }, gender: 'men', movement: 'quartz', caseSizeMm: 42, strapMaterial: 'metal', occasions: [], functions: [], vintage: null },
  variants: [],
  ...overrides,
})

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/reborn/watches" element={<WatchesAdminPage />} />
        <Route path="admin/reborn/watches/:id" element={<WatchEditorPage />} />
        <Route path="admin/reborn/brands" element={<WatchMakersPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
  adminRebornApi.makers.mockReturnValue(envelope(MAKERS))
  adminCatalogApi.list.mockReturnValue(envelope([{ _id: 'l20', label: '20mm', isActive: true }]))
})

describe('Watch Reborn admin (M11 Part 1)', () => {
  it('lists watches with brand, type and stock, and filters by type', async () => {
    const user = userEvent.setup()
    adminRebornApi.watches.mockReturnValue(
      envelope(
        [
          { _id: 'w1', name: 'Titan Neo Splash Blue', slug: 'neo', condition: 'new', maker: { name: 'Titan' }, fromPrice: 549500, stock: 6, variantCount: 2, isActive: true },
          { _id: 'w2', name: '1970s HMT Janata', slug: 'janata', condition: 'vintage', grade: 'good', maker: { name: 'HMT' }, fromPrice: 650000, stock: 0, variantCount: 1, sold: true, isActive: true },
        ],
        { page: 1, limit: 20, total: 2, totalPages: 1 }
      )
    )
    renderAdmin('/admin/reborn/watches')

    const neo = (await screen.findByRole('link', { name: 'Titan Neo Splash Blue' })).closest('tr')
    expect(neo).toHaveTextContent('6 in stock')
    expect(neo).toHaveTextContent('From ₹5,495')
    const janata = screen.getByRole('link', { name: '1970s HMT Janata' }).closest('tr')
    expect(janata).toHaveTextContent('Vintage · Good')
    expect(janata).toHaveTextContent('Sold')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'vintage')
    await waitFor(() => expect(adminRebornApi.watches).toHaveBeenLastCalledWith(expect.objectContaining({ condition: 'vintage' })))
  })

  it('adds a new watch, then opens it to add dial colours', async () => {
    const user = userEvent.setup()
    adminRebornApi.createWatch.mockReturnValue(Promise.resolve({ success: true, message: 'Titan Neo Splash Blue added', data: watch() }))
    adminRebornApi.watch.mockReturnValue(envelope(watch()))
    adminCatalogApi.uploadImages.mockReturnValue(envelope([{ url: 'https://example.com/neo.png' }]))
    renderAdmin('/admin/reborn/watches/new')

    await user.click(await screen.findByRole('button', { name: 'Add watch' }))
    expect(screen.getByText('Please fix the highlighted fields.')).toBeInTheDocument()
    expect(screen.getByText('Choose the brand')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Watch name'), 'Titan Neo Splash Blue')
    expect(screen.getByLabelText('Address (slug)')).toHaveValue('titan-neo-splash-blue')
    await user.selectOptions(screen.getByLabelText('Brand'), 'm1')
    await user.type(screen.getByLabelText('Description'), 'A sporty quartz watch.')
    await user.upload(screen.getByLabelText('Watch photos: choose files'), new File(['x'], 'neo.png', { type: 'image/png' }))
    await user.selectOptions(screen.getByLabelText('Gender'), 'men')
    await user.selectOptions(screen.getByLabelText('Movement'), 'quartz')
    await user.type(screen.getByLabelText('Case size (mm)'), '42')
    await user.selectOptions(screen.getByLabelText('Strap material'), 'metal')
    await user.selectOptions(screen.getByLabelText('Lug width'), 'l20')
    await user.click(screen.getByRole('checkbox', { name: 'Sports' }))
    await user.click(screen.getByRole('button', { name: 'Add watch' }))

    await waitFor(() => expect(adminRebornApi.createWatch).toHaveBeenCalled())
    const [body] = adminRebornApi.createWatch.mock.calls[0]
    expect(body).toMatchObject({
      name: 'Titan Neo Splash Blue',
      slug: 'titan-neo-splash-blue',
      condition: 'new',
      images: ['https://example.com/neo.png'],
      watch: { makerId: 'm1', gender: 'men', movement: 'quartz', caseSizeMm: 42, strapMaterial: 'metal', lugWidthId: 'l20', occasions: ['sports'], warrantyMonths: 24 },
    })
    expect(body.watch.vintage).toBeUndefined()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/reborn/watches/w1'))
    expect(await screen.findByRole('button', { name: 'Add dial colour' })).toBeInTheDocument()
  })

  it('asks a vintage watch for its grade and report', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/reborn/watches/new')

    await user.click(await screen.findByRole('radio', { name: 'Vintage' }))
    expect(screen.getByRole('heading', { name: 'Vintage condition report' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add watch' }))
    expect(screen.getByText('Choose the condition grade')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Condition grade'), 'good')
    expect(screen.getByText('Visible wear consistent with age; every flaw photographed.')).toBeInTheDocument()
  })

  it('adds a dial colour with its price and MRP in rupees', async () => {
    const user = userEvent.setup()
    adminRebornApi.watch.mockReturnValue(envelope(watch()))
    adminRebornApi.addVariant.mockReturnValue(
      Promise.resolve({
        success: true,
        message: 'Variant added',
        data: watch({ variants: [{ _id: 'v1', sku: 'NEO-BLU', dialColour: 'blue', price: 549500, compareAtPrice: 599500, stock: 4, isActive: true }] }),
      })
    )
    renderAdmin('/admin/reborn/watches/w1')

    await user.click(await screen.findByRole('button', { name: 'Add dial colour' }))
    const dialog = screen.getByRole('dialog', { name: 'Add dial colour' })
    await user.type(within(dialog).getByLabelText('SKU'), 'neo-blu')
    await user.selectOptions(within(dialog).getByLabelText('Dial colour'), 'blue')
    await user.type(within(dialog).getByLabelText('Price (₹)'), '5495')
    await user.type(within(dialog).getByLabelText('MRP (₹, optional)'), '5995')
    await user.clear(within(dialog).getByLabelText('Stock'))
    await user.type(within(dialog).getByLabelText('Stock'), '4')
    await user.click(within(dialog).getByRole('button', { name: 'Add variant' }))

    await waitFor(() =>
      expect(adminRebornApi.addVariant).toHaveBeenCalledWith('w1', { sku: 'neo-blu', dialColour: 'blue', price: 549500, compareAtPrice: 599500, stock: 4, images: [] })
    )
    expect(await screen.findByText(/NEO-BLU · ₹5,495 \(MRP ₹5,995\) · 4 in stock/)).toBeInTheDocument()
  })

  it('lets a vintage piece have only one listing, with 0 or 1 available', async () => {
    const user = userEvent.setup()
    adminRebornApi.watch.mockReturnValue(
      envelope(watch({ condition: 'vintage', watch: { ...watch().watch, vintage: { grade: 'good' } }, variants: [] }))
    )
    renderAdmin('/admin/reborn/watches/w1')

    await user.click(await screen.findByRole('button', { name: 'Add price and stock' }))
    const dialog = screen.getByRole('dialog', { name: 'Price and stock' })
    await user.type(within(dialog).getByLabelText('SKU'), 'VIN-1')
    await user.type(within(dialog).getByLabelText('Price (₹)'), '6500')
    await user.clear(within(dialog).getByLabelText('Available (0 or 1)'))
    await user.type(within(dialog).getByLabelText('Available (0 or 1)'), '2')
    await user.click(within(dialog).getByRole('button', { name: 'Add variant' }))
    expect(within(dialog).getByText('A vintage piece: 0 or 1')).toBeInTheDocument()
    expect(adminRebornApi.addVariant).not.toHaveBeenCalled()
  })

  it('adds a brand and marks dealer status', async () => {
    const user = userEvent.setup()
    adminRebornApi.createMaker.mockReturnValue(Promise.resolve({ success: true, message: 'Watch brand created successfully', data: { _id: 'm3' } }))
    renderAdmin('/admin/reborn/brands')

    expect(await screen.findByRole('row', { name: /^HMT/ })).toHaveTextContent('Vintage only')
    expect(screen.getByRole('row', { name: /^Titan/ })).toHaveTextContent('Authorised dealer')

    await user.click(screen.getByRole('button', { name: 'Add brand' }))
    const dialog = screen.getByRole('dialog', { name: 'Add brand' })
    await user.type(within(dialog).getByLabelText('Brand name'), 'Casio')
    await user.type(within(dialog).getByLabelText('Country of origin'), 'Japan')
    await user.click(within(dialog).getByRole('button', { name: 'Add brand' }))

    await waitFor(() =>
      expect(adminRebornApi.createMaker).toHaveBeenCalledWith(expect.objectContaining({ name: 'Casio', slug: 'casio', countryOfOrigin: 'Japan', isAuthorised: true }))
    )
  })
})
