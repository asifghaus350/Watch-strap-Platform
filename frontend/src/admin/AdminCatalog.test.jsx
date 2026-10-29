import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminCatalogApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import { inputToPaise, paiseToInput, slugify } from './format'
import CatalogSettingsPage from './pages/CatalogSettingsPage'
import ProductEditorPage from './pages/ProductEditorPage'
import ProductsPage from './pages/ProductsPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: {
    products: vi.fn(),
    product: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    createVariant: vi.fn(),
    updateVariant: vi.fn(),
    setVariantStatus: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    setStatus: vi.fn(),
    uploadImages: vi.fn(),
  },
}))

const LISTS = {
  categories: [
    { _id: 'c1', name: 'Leather Straps', slug: 'leather', type: 'strapType', sortOrder: 1, isActive: true },
    { _id: 'c2', name: 'Rubber Straps', slug: 'rubber', type: 'strapType', sortOrder: 2, isActive: false },
    { _id: 'c3', name: 'Apple Watch Straps', slug: 'apple-watch-straps', type: 'device', sortOrder: 1, isActive: true },
  ],
  collections: [{ _id: 'k1', name: 'Heritage', slug: 'heritage', featured: true, sortOrder: 1, isActive: true }],
  materials: [{ _id: 'm1', name: 'Full-Grain Leather', slug: 'full-grain-leather', sortOrder: 1, isActive: true }],
  colors: [{ _id: 'col1', name: 'Tan', slug: 'tan', hexCode: '#C68E57', sortOrder: 1, isActive: true }],
  'lug-widths': [
    { _id: 'l20', value: 20, unit: 'mm', label: '20mm', isActive: true },
    { _id: 'l22', value: 22, unit: 'mm', label: '22mm', isActive: true },
  ],
}

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/products" element={<ProductsPage />} />
        <Route path="admin/products/:id" element={<ProductEditorPage />} />
        <Route path="admin/catalog" element={<CatalogSettingsPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

const product = (overrides = {}) => ({
  _id: 'p1',
  name: 'Heritage Leather',
  slug: 'heritage-leather',
  shortDescription: 'Full-grain leather strap',
  description: 'Hand-stitched strap.',
  categoryIds: [LISTS.categories[0], LISTS.categories[2]],
  collectionIds: [LISTS.collections[0]],
  images: ['https://example.com/a.jpg'],
  careInstructions: '',
  warranty: '1 year',
  isFeatured: false,
  isNewArrival: false,
  bestSellerOverride: false,
  isActive: true,
  updatedAt: '2026-09-30T00:00:00.000Z',
  variants: [
    {
      _id: 'v1',
      sku: 'HFL-20-TAN',
      fitting: 'standard',
      lugWidthId: { _id: 'l20', label: '20mm' },
      colorId: { _id: 'col1', name: 'Tan' },
      materialId: { _id: 'm1', name: 'Full-Grain Leather' },
      price: 249900,
      compareAtPrice: 299900,
      stock: 3,
      lowStockThreshold: 5,
      images: [],
      isActive: true,
    },
  ],
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' } }))
  adminCatalogApi.list.mockImplementation((resource) => envelope(LISTS[resource]))
})

describe('format helpers', () => {
  it('converts between rupee text and paise', () => {
    expect(inputToPaise('2,499')).toBe(249900)
    expect(inputToPaise('₹ 2499.5')).toBe(249950)
    expect(inputToPaise('')).toBeNull()
    expect(Number.isNaN(inputToPaise('12.345'))).toBe(true)
    expect(Number.isNaN(inputToPaise('abc'))).toBe(true)
    expect(paiseToInput(249900)).toBe('2499')
    expect(paiseToInput(249950)).toBe('2499.50')
    expect(paiseToInput(null)).toBe('')
  })

  it('makes slugs the way the API expects', () => {
    expect(slugify('Heritage Full-Grain  Leather!')).toBe('heritage-full-grain-leather')
    expect(slugify('Crème Brûlée')).toBe('creme-brulee')
  })
})

describe('ProductsPage', () => {
  it('lists every product with its price, variants, flags and status', async () => {
    adminCatalogApi.products.mockReturnValue(
      envelope(
        [
          { _id: 'p1', name: 'Heritage Leather', slug: 'heritage-leather', image: null, fromPrice: 249900, variantCount: 4, inStock: true, onSale: true, isFeatured: true, isActive: true },
          { _id: 'p2', name: 'Draft Strap', slug: 'draft-strap', image: null, fromPrice: null, variantCount: 0, inStock: false, isActive: false },
        ],
        { page: 1, limit: 20, total: 2, totalPages: 1 }
      )
    )
    renderAdmin('/admin/products')

    const link = await screen.findByRole('link', { name: 'Heritage Leather' })
    expect(link).toHaveAttribute('href', '/admin/products/p1')
    const rows = within(screen.getByRole('table', { name: 'Products' })).getAllByRole('row')
    expect(within(rows[1]).getByText('From ₹2,499')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Featured')).toBeInTheDocument()
    expect(within(rows[2]).getByText('None yet')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Inactive')).toBeInTheDocument()
    expect(adminCatalogApi.products).toHaveBeenCalledWith(expect.objectContaining({ sort: 'newest', page: 1 }))

    // Inactive categories are not offered as a filter.
    const filter = screen.getByRole('combobox', { name: 'Category' })
    expect(within(filter).queryByRole('option', { name: 'Rubber Straps' })).not.toBeInTheDocument()
  })
})

describe('ProductEditorPage: new product', () => {
  it('checks the form, then creates the product and opens it to add variants', async () => {
    const user = userEvent.setup()
    adminCatalogApi.createProduct.mockReturnValue(envelope({ _id: 'p9' }))
    adminCatalogApi.product.mockReturnValue(envelope(product({ _id: 'p9', variants: [] })))
    renderAdmin('/admin/products/new')

    await user.click(await screen.findByRole('button', { name: 'Create product' }))
    expect(screen.getByText('Please fix the highlighted fields.')).toBeInTheDocument()
    expect(screen.getByText('Choose the strap type')).toBeInTheDocument()
    // Photos are optional: a strap may keep them on its colours (variants).
    expect(screen.queryByText('Add at least one image')).not.toBeInTheDocument()
    expect(adminCatalogApi.createProduct).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Product name'), 'Vintage Suede Café')
    expect(screen.getByLabelText('Slug')).toHaveValue('vintage-suede-cafe')
    await user.type(screen.getByLabelText('Description'), 'Soft suede.')
    await user.selectOptions(screen.getByLabelText('Strap type'), 'c1')
    expect(within(screen.getByLabelText('Strap type')).queryByRole('option', { name: 'Rubber Straps' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Apple Watch Straps' }))
    await user.type(screen.getByLabelText('Product images: image URL'), 'https://example.com/suede.jpg{Enter}')
    await user.click(screen.getByRole('switch', { name: 'Featured' }))
    await user.click(screen.getByRole('button', { name: 'Create product' }))

    await waitFor(() => expect(adminCatalogApi.createProduct).toHaveBeenCalled())
    expect(adminCatalogApi.createProduct.mock.calls[0][0]).toMatchObject({
      name: 'Vintage Suede Café',
      slug: 'vintage-suede-cafe',
      categoryIds: ['c1', 'c3'],
      collectionIds: [],
      images: ['https://example.com/suede.jpg'],
      isFeatured: true,
      isActive: true,
    })
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/products/p9'))
  })

  it('shows server field errors next to the field', async () => {
    const user = userEvent.setup()
    adminCatalogApi.product.mockReturnValue(envelope(product()))
    adminCatalogApi.updateProduct.mockRejectedValue(
      new ApiError('Product with the same name or slug already exists', 409)
    )
    renderAdmin('/admin/products/p1')

    await user.click(await screen.findByRole('button', { name: 'Save product' }))

    expect(await screen.findByText('Product with the same name or slug already exists')).toBeInTheDocument()
  })
})

describe('images', () => {
  it('uploads image files and refuses other file types', async () => {
    adminCatalogApi.uploadImages.mockReturnValue(envelope([{ url: 'http://localhost:5000/uploads/abc.webp' }]))
    renderAdmin('/admin/products/new')

    const input = await screen.findByLabelText('Product images: choose files')
    fireEvent.change(input, { target: { files: [new File(['text'], 'notes.txt', { type: 'text/plain' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('notes.txt is not a JPG, PNG or WebP image')
    expect(adminCatalogApi.uploadImages).not.toHaveBeenCalled()

    const image = new File(['img'], 'strap.webp', { type: 'image/webp' })
    fireEvent.change(input, { target: { files: [image] } })

    expect(await screen.findByRole('img', { name: 'Image 1' })).toHaveAttribute('src', 'http://localhost:5000/uploads/abc.webp')
    expect(adminCatalogApi.uploadImages).toHaveBeenCalledWith([image])
    expect(screen.getByText('Main')).toBeInTheDocument()
  })
})

describe('ProductEditorPage: variants', () => {
  beforeEach(() => adminCatalogApi.product.mockReturnValue(envelope(product())))

  it('lists variants with sale price and low stock', async () => {
    renderAdmin('/admin/products/p1')

    const table = await screen.findByRole('table', { name: 'Variants of Heritage Leather' })
    const row = within(table).getAllByRole('row')[1]
    expect(within(row).getByText('HFL-20-TAN', { selector: '.font-medium' })).toBeInTheDocument()
    expect(within(row).getByText('Tan · 20mm · Full-Grain Leather')).toBeInTheDocument()
    expect(within(row).getByText('₹2,999')).toHaveClass('line-through')
    expect(within(row).getByText('3')).toHaveClass('text-cognac-dark')
  })

  it('adds a variant, checking lug width and prices and sending paise', async () => {
    const user = userEvent.setup()
    adminCatalogApi.createVariant.mockReturnValue(envelope({ _id: 'v2', sku: 'HFL-22-TAN' }))
    renderAdmin('/admin/products/p1')

    await user.click(await screen.findByRole('button', { name: 'Add variant' }))
    const dialog = screen.getByRole('dialog', { name: 'Add a variant to Heritage Leather' })
    await user.type(within(dialog).getByLabelText('SKU'), 'hfl-22-tan')
    expect(within(dialog).getByLabelText('SKU')).toHaveValue('HFL-22-TAN')
    await user.type(within(dialog).getByLabelText('Price (₹)'), '2,499')
    await user.type(within(dialog).getByLabelText('Original price (₹, optional)'), '1999')
    await user.click(within(dialog).getByRole('button', { name: 'Add variant' }))

    expect(within(dialog).getByText('Standard straps need a lug width')).toBeInTheDocument()
    expect(within(dialog).getByText('The original price must be higher than the selling price')).toBeInTheDocument()
    expect(adminCatalogApi.createVariant).not.toHaveBeenCalled()

    await user.selectOptions(within(dialog).getByLabelText('Lug width'), 'l22')
    await user.selectOptions(within(dialog).getByLabelText('Colour'), 'col1')
    await user.clear(within(dialog).getByLabelText('Original price (₹, optional)'))
    await user.type(within(dialog).getByLabelText('Original price (₹, optional)'), '2999')
    await user.clear(within(dialog).getByLabelText('Opening stock'))
    await user.type(within(dialog).getByLabelText('Opening stock'), '8')
    await user.click(within(dialog).getByRole('button', { name: 'Add variant' }))

    await waitFor(() => expect(adminCatalogApi.createVariant).toHaveBeenCalled())
    expect(adminCatalogApi.createVariant.mock.calls[0][0]).toMatchObject({
      productId: 'p1',
      sku: 'HFL-22-TAN',
      fitting: 'standard',
      lugWidthId: 'l22',
      colorId: 'col1',
      materialId: null,
      price: 249900,
      compareAtPrice: 299900,
      stock: 8,
      lowStockThreshold: 5,
      wristSizeMin: null,
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('Variant HFL-22-TAN added')).toBeInTheDocument()
  })

  it('lets a brand-connector strap skip the lug width and name its size', async () => {
    const user = userEvent.setup()
    adminCatalogApi.createVariant.mockReturnValue(envelope({ _id: 'v3', sku: 'AWL-L' }))
    renderAdmin('/admin/products/p1')

    await user.click(await screen.findByRole('button', { name: 'Add variant' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: /Brand connector/ }))
    await user.type(within(dialog).getByLabelText('SKU'), 'AWL-L')
    await user.type(within(dialog).getByLabelText('Size shown to customers'), 'Large · 44–49mm')
    await user.type(within(dialog).getByLabelText('Price (₹)'), '3499')
    await user.click(within(dialog).getByRole('button', { name: 'Add variant' }))

    await waitFor(() =>
      expect(adminCatalogApi.createVariant).toHaveBeenCalledWith(
        expect.objectContaining({ fitting: 'proprietary', lugWidthId: null, optionLabel: 'Large · 44–49mm', price: 349900 })
      )
    )
  })

  it('edits a variant, keeping its values, and asks before deactivating', async () => {
    const user = userEvent.setup()
    adminCatalogApi.updateVariant.mockReturnValue(envelope({ _id: 'v1', sku: 'HFL-20-TAN' }))
    adminCatalogApi.setVariantStatus.mockReturnValue(envelope({}))
    renderAdmin('/admin/products/p1')

    await user.click(await screen.findByRole('button', { name: 'Edit HFL-20-TAN' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit HFL-20-TAN' })
    expect(within(dialog).getByLabelText('Price (₹)')).toHaveValue('2499')
    expect(within(dialog).getByLabelText('Stock')).toHaveValue('3')
    await user.clear(within(dialog).getByLabelText('Stock'))
    await user.type(within(dialog).getByLabelText('Stock'), '12')
    await user.click(within(dialog).getByRole('button', { name: 'Save variant' }))
    await waitFor(() => expect(adminCatalogApi.updateVariant).toHaveBeenCalledWith('v1', expect.objectContaining({ stock: 12, price: 249900 })))
    expect(adminCatalogApi.updateVariant.mock.calls[0][1].productId).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Deactivate HFL-20-TAN' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Deactivate HFL-20-TAN?' })).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(adminCatalogApi.setVariantStatus).toHaveBeenCalledWith('v1', false))
  })
})

describe('CatalogSettingsPage', () => {
  it('lists categories and switches lists with tabs kept in the URL', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/catalog')

    expect(await screen.findByRole('button', { name: 'Edit Leather Straps' })).toBeInTheDocument()
    expect(screen.getAllByText('Strap type').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Colours' }))
    expect(await screen.findByText('#C68E57')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/catalog?tab=colors')

    await user.click(screen.getByRole('tab', { name: 'Lug widths' }))
    expect(await screen.findByText('22 mm')).toBeInTheDocument()
  })

  it('adds a category with a slug that follows the name', async () => {
    const user = userEvent.setup()
    adminCatalogApi.create.mockReturnValue(envelope({ _id: 'c9', name: 'Canvas Straps' }))
    renderAdmin('/admin/catalog')

    await user.click(await screen.findByRole('button', { name: 'Add category' }))
    const dialog = screen.getByRole('dialog', { name: 'Add category' })
    await user.type(within(dialog).getByLabelText('Name'), 'Canvas Straps')
    expect(within(dialog).getByLabelText('Slug')).toHaveValue('canvas-straps')
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'device')
    await user.clear(within(dialog).getByLabelText('Sort order'))
    await user.type(within(dialog).getByLabelText('Sort order'), '6')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    await waitFor(() =>
      expect(adminCatalogApi.create).toHaveBeenCalledWith('categories', {
        name: 'Canvas Straps',
        slug: 'canvas-straps',
        type: 'device',
        description: '',
        image: null,
        sortOrder: 6,
      })
    )
    expect(await screen.findByText('Canvas Straps added')).toBeInTheDocument()
  })

  it('suggests a lug width label and checks colour codes', async () => {
    const user = userEvent.setup()
    adminCatalogApi.create.mockReturnValue(envelope({ _id: 'l18', label: '18mm' }))
    renderAdmin('/admin/catalog?tab=lug-widths')

    await user.click(await screen.findByRole('button', { name: 'Add lug width' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Width (mm)'), '18')
    expect(within(dialog).getByLabelText('Label')).toHaveValue('18mm')
    await user.click(within(dialog).getByRole('button', { name: 'Add lug width' }))
    await waitFor(() => expect(adminCatalogApi.create).toHaveBeenCalledWith('lug-widths', { value: 18, label: '18mm', image: null }))
  })

  it('asks before deactivating and then does it', async () => {
    const user = userEvent.setup()
    adminCatalogApi.setStatus.mockReturnValue(envelope({}))
    renderAdmin('/admin/catalog?tab=materials')

    await user.click(await screen.findByRole('button', { name: 'Deactivate Full-Grain Leather' }))
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Full-Grain Leather?' })
    expect(dialog).toHaveTextContent('Products that use it keep it')
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    await waitFor(() => expect(adminCatalogApi.setStatus).toHaveBeenCalledWith('materials', 'm1', false))
  })
})
