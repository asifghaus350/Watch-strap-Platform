import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adminPromoTileApi, authApi, rebornApi, settingsApi, wishlistApi } from '../../api/endpoints'
import { DEFAULT_SETTINGS } from '../../config/site'
import PromoTilesPage from '../../admin/pages/PromoTilesPage'
import CompareBar from '../../components/product/CompareBar'
import { clearWatchCompare, reloadWatchCompare } from '../../hooks/useCompare'
import AdminRoute from '../../routes/AdminRoute'
import { envelope, renderWithProviders } from '../../test/render'
import { readRebornParams, toRebornQuery, toggleRebornValue } from '../../utils/rebornFilters'
import { RebornAllPage, RebornBrandPage, RebornComparePage, RebornHomePage, RebornNewPage, RebornVintagePage } from './RebornPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  rebornApi: { home: vi.fn(), watches: vi.fn(), watch: vi.fn(), brands: vi.fn(), brand: vi.fn(), tiles: vi.fn() },
  settingsApi: { get: vi.fn() },
  wishlistApi: { get: vi.fn(), add: vi.fn(), remove: vi.fn() },
  adminPromoTileApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), remove: vi.fn() },
  adminCatalogApi: { uploadImages: vi.fn() },
}))

const card = (overrides = {}) => ({
  _id: 'w1',
  name: 'Titan Neo Splash',
  slug: 'titan-neo-splash',
  condition: 'new',
  image: '',
  maker: { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true },
  gender: 'men',
  price: 549500,
  compareAtPrice: 599500,
  discountPercent: 8,
  priceVaries: true,
  variantId: null,
  dialColours: ['blue', 'black'],
  inStock: true,
  sold: false,
  ratingAvg: 0,
  ratingCount: 0,
  badge: { type: 'best', label: 'Best seller' },
  vintage: null,
  ...overrides,
})

const facets = (selectedBrand = []) => [
  { key: 'condition', label: 'Type', single: false, options: [{ value: 'new', label: 'New', count: 3, selected: false }] },
  {
    key: 'brand',
    label: 'Brand',
    single: false,
    options: [
      { value: 'titan', label: 'Titan', count: 2, selected: selectedBrand.includes('titan') },
      { value: 'casio', label: 'Casio', count: 1, selected: selectedBrand.includes('casio') },
    ],
  },
  {
    key: 'discount',
    label: 'Discount',
    single: true,
    options: [{ value: '10', label: '10% off or more', count: 1, selected: false }],
  },
  { key: 'glass', label: 'Glass', single: false, options: [{ value: 'sapphire', label: 'Sapphire', count: 3, selected: false }] },
]

const page = (items, extra = {}) => envelope(items, { page: 1, limit: 24, total: items.length, totalPages: 1, sort: 'featured', facets: facets(), ...extra })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  act(() => clearWatchCompare())
  rebornApi.tiles.mockReturnValue(envelope([]))
  rebornApi.brands.mockReturnValue(envelope([]))
  settingsApi.get.mockReturnValue(envelope(DEFAULT_SETTINGS))
})

describe('Saving a watch from its card', () => {
  it('saves it to the wishlist when signed in, and sends a visitor to sign in', async () => {
    const user = userEvent.setup()
    rebornApi.watches.mockReturnValue(page([card(), card({ _id: 'w9', name: '1982 HMT Pilot', slug: 'hmt-pilot', condition: 'vintage', sold: true, vintage: { grade: 'good', year: 1982 } })]))
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role: 'customer' } }))
    wishlistApi.get.mockReturnValue(envelope([]))
    wishlistApi.add.mockReturnValue(envelope([{ _id: 'w1', name: 'Titan Neo Splash', kind: 'watch' }]))
    renderWithProviders(<RebornNewPage />, { url: '/reborn/new' })

    await user.click(await screen.findByRole('button', { name: 'Save Titan Neo Splash to wishlist' }))
    expect(wishlistApi.add).toHaveBeenCalledWith('w1')
    expect(await screen.findByRole('button', { name: 'Remove Titan Neo Splash from wishlist' })).toHaveAttribute('aria-pressed', 'true')
    // A sold vintage piece has no heart.
    expect(screen.queryByRole('button', { name: /1982 HMT Pilot to wishlist/ })).not.toBeInTheDocument()
  })

  it('asks a visitor to sign in first', async () => {
    const user = userEvent.setup()
    rebornApi.watches.mockReturnValue(page([card()]))
    renderWithProviders(<RebornNewPage />, { url: '/reborn/new' })

    await user.click(await screen.findByRole('button', { name: 'Save Titan Neo Splash to wishlist' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
    expect(wishlistApi.add).not.toHaveBeenCalled()
  })
})

describe('Watch Reborn filters in the URL', () => {
  it('reads comma lists, toggles values and goes back to page 1', () => {
    const params = new URLSearchParams('brand=titan,casio&sort=price_asc&page=3&inStock=true')
    const state = readRebornParams(params)
    expect(state).toEqual({ filters: { brand: ['titan', 'casio'] }, search: '', inStock: true, sort: 'price_asc', page: 3 })
    expect(toRebornQuery(state, { condition: 'new' })).toEqual({ sort: 'price_asc', page: 3, limit: 24, brand: 'titan,casio', condition: 'new', inStock: 'true' })

    expect(toggleRebornValue(params, 'brand', 'titan').toString()).toBe('brand=casio&sort=price_asc&inStock=true')
    expect(toggleRebornValue(params, 'discount', '20', true).get('discount')).toBe('20')
    expect(toggleRebornValue(new URLSearchParams('discount=10'), 'discount', '20', true).get('discount')).toBe('20')
  })
})

describe('Watch Reborn listings (M11 Part 2)', () => {
  it('shows cards with brand, price, MRP and one badge, and a promo tile after its position', async () => {
    rebornApi.watches.mockReturnValue(page([card(), card({ _id: 'w2', name: 'Casio A168', slug: 'casio-a168', maker: { name: 'Casio', slug: 'casio' }, gender: 'unisex', compareAtPrice: null, discountPercent: 0, priceVaries: false, badge: { type: 'few', label: 'Only 1 left' }, dialColours: ['silver'] })]))
    rebornApi.tiles.mockReturnValue(envelope([{ _id: 't1', title: 'Automatics week', link: '/reborn/new?movement=automatic', linkLabel: 'Shop automatics', position: 1, tone: 'dark' }]))
    renderWithProviders(<RebornNewPage />, { url: '/reborn/new' })

    const neo = (await screen.findByRole('link', { name: 'Titan Neo Splash' })).closest('article')
    expect(neo).toHaveTextContent("Titan | Men's watch")
    expect(neo).toHaveTextContent('From₹5,495MRP ₹5,9958% off')
    expect(neo).toHaveTextContent('Best seller')
    expect(within(neo).getByRole('list', { name: '2 dial colours' })).toBeInTheDocument()
    expect(screen.getByText('Only 1 left')).toBeInTheDocument()
    expect(screen.getByText('2 watches')).toBeInTheDocument()
    expect(rebornApi.watches).toHaveBeenCalledWith({ sort: 'featured', page: 1, limit: 24, condition: 'new' })

    // The tile sits after the first card.
    const tile = screen.getByRole('link', { name: /Automatics week/ })
    expect(tile).toHaveAttribute('href', '/reborn/new?movement=automatic')
    const grid = tile.parentElement
    expect([...grid.children].indexOf(tile)).toBe(1)
  })

  it('ticks a brand with its count, shows a chip, and hides filters the page fixes or that cannot narrow', async () => {
    const user = userEvent.setup()
    rebornApi.watches.mockImplementation((query) =>
      page([card()], { facets: facets(query.brand ? query.brand.split(',') : []), total: query.brand ? 2 : 3 })
    )
    renderWithProviders(<RebornNewPage />, { url: '/reborn/new' })

    const filters = await screen.findByRole('complementary', { name: 'Filters' })
    await within(filters).findByText('Brand')
    expect(within(filters).queryByText('Type')).not.toBeInTheDocument()
    // Sapphire covers all 3 watches: ticking it would change nothing.
    expect(within(filters).queryByText('Glass')).not.toBeInTheDocument()
    const titan = within(filters).getByRole('checkbox', { name: /Titan/ })
    expect(titan.closest('label')).toHaveTextContent('Titan2 watches')

    await user.click(titan)
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/reborn/new?brand=titan'))
    expect(rebornApi.watches).toHaveBeenLastCalledWith(expect.objectContaining({ brand: 'titan', condition: 'new' }))
    const chip = await screen.findByRole('button', { name: /^Titan\s*Remove filter$/ })
    await user.click(chip)
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/reborn\/new$/))
  })

  it('lists every watch on All watches, with brand tiles and the Type filter', async () => {
    rebornApi.brands.mockReturnValue(
      envelope([
        { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true, counts: { new: 6, vintage: 1 } },
        { _id: 'm2', name: 'HMT', slug: 'hmt', isAuthorised: false, counts: { new: 0, vintage: 3 } },
      ])
    )
    rebornApi.watches.mockReturnValue(
      page([card()], {
        facets: [{ key: 'condition', label: 'Type', single: false, options: [{ value: 'new', label: 'New', count: 30, selected: false }, { value: 'vintage', label: 'Vintage', count: 7, selected: false }] }],
        total: 37,
      })
    )
    renderWithProviders(<RebornAllPage />, { url: '/reborn/watches' })

    expect(await screen.findByRole('heading', { level: 1, name: 'All watches' })).toBeInTheDocument()
    const brands = await screen.findByRole('region', { name: 'Shop by brand' })
    expect(within(brands).getByRole('link', { name: /^Titan/ })).toHaveTextContent('Authorised dealer6 new · 1 vintage')
    expect(within(brands).getByRole('link', { name: /^HMT/ })).toHaveAttribute('href', '/reborn/brand/hmt')
    const filters = screen.getByRole('complementary', { name: 'Filters' })
    expect(await within(filters).findByRole('checkbox', { name: /^Vintage/ })).toBeInTheDocument()
    // No type fixed by the page.
    expect(rebornApi.watches).toHaveBeenCalledWith({ sort: 'featured', page: 1, limit: 24 })
    expect(rebornApi.tiles).toHaveBeenCalledWith('reborn-all')
  })

  it('lists vintage with the sold piece greyed out and no discount sort', async () => {
    rebornApi.watches.mockReturnValue(
      page([
        card({ _id: 'v1', name: '1970s HMT Janata', condition: 'vintage', maker: { name: 'HMT', slug: 'hmt' }, compareAtPrice: null, priceVaries: false, badge: null, dialColours: ['white'], vintage: { grade: 'good', year: null, decade: '1970s' } }),
        card({ _id: 'v2', name: '1982 HMT Pilot', condition: 'vintage', maker: { name: 'HMT', slug: 'hmt' }, compareAtPrice: null, priceVaries: false, sold: true, inStock: false, badge: { type: 'sold', label: 'Sold' }, dialColours: ['black'], vintage: { grade: 'very-good', year: 1982, decade: '1980s' } }),
      ])
    )
    renderWithProviders(<RebornVintagePage />, { url: '/reborn/vintage' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Vintage watches' })).toBeInTheDocument()
    const janata = (await screen.findByRole('link', { name: '1970s HMT Janata' })).closest('article')
    expect(janata).toHaveTextContent('HMT | Vintage · 1970s · Good')
    const pilot = screen.getByRole('link', { name: '1982 HMT Pilot' }).closest('article')
    expect(pilot).toHaveTextContent('Sold')
    expect(pilot).toHaveTextContent('Vintage · 1982 · Very good')
    expect(within(screen.getByRole('combobox')).queryByRole('option', { name: 'Biggest discount' })).not.toBeInTheDocument()
    expect(rebornApi.tiles).toHaveBeenCalledWith('reborn-vintage')
  })

  it('opens a brand page with its dealer line, and says when a brand is unknown', async () => {
    rebornApi.brand.mockImplementation((slug) =>
      slug === 'casio'
        ? envelope({ _id: 'm2', name: 'Casio', slug: 'casio', isAuthorised: true, countryOfOrigin: 'Japan', description: 'Digital classics.', counts: { new: 1, vintage: 0 } })
        : Promise.reject(Object.assign(new Error('Brand not found'), { status: 404 }))
    )
    rebornApi.watches.mockReturnValue(page([card({ name: 'Casio A168', slug: 'casio-a168' })]))
    renderWithProviders(<Routes><Route path="/reborn/brand/:brand" element={<RebornBrandPage />} /></Routes>, { url: '/reborn/brand/casio' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Casio watches' })).toBeInTheDocument()
    expect(screen.getByText('Authorised dealer · Official brand warranty · Japan')).toBeInTheDocument()
    await waitFor(() => expect(rebornApi.watches).toHaveBeenCalledWith(expect.objectContaining({ brand: 'casio' })))
    expect(rebornApi.watches.mock.calls[0][0].condition).toBeUndefined()
  })

  it('shows "Brand not found" for an unknown brand', async () => {
    rebornApi.brand.mockReturnValue(Promise.reject(Object.assign(new Error('Brand not found'), { status: 404 })))
    renderWithProviders(<Routes><Route path="/reborn/brand/:brand" element={<RebornBrandPage />} /></Routes>, { url: '/reborn/brand/rolex' })
    expect(await screen.findByText('Brand not found')).toBeInTheDocument()
    expect(rebornApi.watches).not.toHaveBeenCalled()
  })
})

describe('Watch Reborn home (M11 Part 2)', () => {
  it('shows new and vintage counts, brands with dealer status, tiles and picks', async () => {
    rebornApi.home.mockReturnValue(
      envelope({
        counts: { new: 30, vintage: 7 },
        makers: [
          { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true, counts: { new: 6, vintage: 1 } },
          { _id: 'm2', name: 'HMT', slug: 'hmt', isAuthorised: false, counts: { new: 0, vintage: 3 } },
        ],
        newArrivals: [card()],
        bestSellers: [],
        vintagePicks: [card({ _id: 'v1', name: '1970s HMT Janata', condition: 'vintage', vintage: { grade: 'good', decade: '1970s' } })],
        tiles: [{ _id: 't1', title: 'Every flaw photographed', link: '/reborn/vintage', linkLabel: 'See vintage', tone: 'light', position: 0 }],
      })
    )
    renderWithProviders(<RebornHomePage />, { url: '/reborn' })

    expect(await screen.findByText('30 on sale')).toBeInTheDocument()
    expect(screen.getByText('7 on sale')).toBeInTheDocument()
    const titan = screen.getByRole('link', { name: /^Titan\s*Authorised/ })
    expect(titan).toHaveAttribute('href', '/reborn/brand/titan')
    expect(titan).toHaveTextContent('Authorised dealer6 new · 1 vintage')
    expect(screen.getByRole('link', { name: /^HMT\s*Vintage only/ })).toHaveTextContent('Vintage only3 vintage')
    const highlights = screen.getByRole('region', { name: 'Highlights' })
    expect(within(highlights).getByRole('link', { name: /Every flaw photographed/ })).toHaveAttribute('href', '/reborn/vintage')
    expect(screen.getByRole('heading', { name: 'New arrivals' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Best sellers' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '1970s HMT Janata' }).closest('article')).toHaveTextContent('Vintage · 1970s · Good')
  })
})

describe('Watch Reborn home from the admin (Homepage → Watches)', () => {
  it('follows the saved order, words, photo and hidden sections', async () => {
    const sections = DEFAULT_SETTINGS.rebornHomeSections
    const by = (type, changes = {}) => ({ ...sections.find((section) => section.type === type), ...changes })
    settingsApi.get.mockReturnValue(
      envelope({
        ...DEFAULT_SETTINGS,
        rebornHomeSections: [
          by('hero', { title: 'Watches worth keeping', text: 'Hand-picked, new and old.', image: 'https://images.example.com/hero.webp' }),
          by('brands', { title: 'Our brands', text: 'Pick a brand.' }),
          by('vintage_picks', { title: 'Old souls' }),
          by('conditions', { isVisible: false, images: ['https://images.example.com/new.webp', ''] }),
          by('highlights'),
          by('new_arrivals', { isVisible: false }),
          by('best_sellers'),
        ],
      })
    )
    rebornApi.home.mockReturnValue(
      envelope({
        counts: { new: 3, vintage: 1 },
        makers: [{ _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true, counts: { new: 6, vintage: 0 }, tileImage: 'https://images.example.com/titan.webp' }],
        newArrivals: [card()],
        bestSellers: [],
        vintagePicks: [card({ _id: 'v1', name: '1970s HMT Janata', condition: 'vintage', vintage: { grade: 'good', decade: '1970s' } })],
        tiles: [],
      })
    )
    renderWithProviders(<RebornHomePage />, { url: '/reborn' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Watches worth keeping' })).toBeInTheDocument()
    expect(screen.getByText('Hand-picked, new and old.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Our brands' })).toBeInTheDocument()
    expect(screen.getByText('Pick a brand.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'All watches' })).toHaveLength(2)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(headings).toEqual(['Our brands', 'Old souls'])
    expect(screen.queryByText('3 on sale')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'New arrivals' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Titan\s*Authorised/ }).querySelector('img')).toHaveAttribute('src', 'https://images.example.com/titan.webp')
  })
})

describe('New and Vintage card photos', () => {
  it('shows the photo the admin chose on each card, else the newest watch photo', async () => {
    const sections = DEFAULT_SETTINGS.rebornHomeSections.map((section) =>
      section.type === 'conditions' ? { ...section, images: ['', 'https://images.example.com/vintage.webp'] } : section
    )
    settingsApi.get.mockReturnValue(envelope({ ...DEFAULT_SETTINGS, rebornHomeSections: sections }))
    rebornApi.home.mockReturnValue(
      envelope({ counts: { new: 3, vintage: 1 }, cardImages: { new: 'https://images.example.com/newest.webp', vintage: 'https://images.example.com/old.webp' }, makers: [], newArrivals: [], bestSellers: [], vintagePicks: [], tiles: [] })
    )
    renderWithProviders(<RebornHomePage />, { url: '/reborn' })

    const vintage = await screen.findByRole('link', { name: /^Vintage\s*One of each/ })
    await waitFor(() => expect(vintage.querySelector('img')).toHaveAttribute('src', 'https://images.example.com/vintage.webp'))
    // No admin photo for New: the newest new watch's photo.
    expect(screen.getByRole('link', { name: /^New\s*Authorised/ }).querySelector('img')).toHaveAttribute('src', 'https://images.example.com/newest.webp')
  })
})

describe('Comparing watches (M11 Part 2)', () => {
  it('keeps watches apart from straps and compares them side by side', async () => {
    const user = userEvent.setup()
    rebornApi.watches.mockReturnValue(page([card()]))
    renderWithProviders(
      <>
        <RebornNewPage />
        <CompareBar />
      </>,
      { url: '/reborn/new' }
    )

    await user.click(await screen.findByRole('button', { name: 'Compare Titan Neo Splash' }))
    const bar = screen.getByRole('region', { name: 'Watches to compare' })
    expect(bar).toHaveTextContent('1 of 4 watches picked')
    expect(within(bar).getByRole('link', { name: 'Compare' })).toHaveAttribute('href', '/reborn/compare')
    expect(JSON.parse(localStorage.getItem('ws_compare_watches'))).toEqual([{ _id: 'w1', slug: 'titan-neo-splash', name: 'Titan Neo Splash' }])
    expect(localStorage.getItem('ws_compare')).toBeNull()
  })

  it('shows the facts of each watch', async () => {
    localStorage.setItem('ws_compare_watches', JSON.stringify([{ _id: 'w1', slug: 'titan-neo-splash', name: 'Titan Neo Splash' }]))
    act(() => reloadWatchCompare())
    rebornApi.watch.mockReturnValue(
      envelope({
        _id: 'w1',
        name: 'Titan Neo Splash',
        slug: 'titan-neo-splash',
        condition: 'new',
        images: [],
        maker: { name: 'Titan' },
        watch: { gender: 'men', movement: 'quartz', caseSizeMm: 42, strapMaterial: 'metal', lugWidthId: { label: '22mm' }, waterResistanceM: 100, functions: ['day-date'], warrantyMonths: 24, referenceNumber: '1730KM01' },
        variants: [
          { _id: 'v1', dialColour: 'blue', price: 549500, stock: 4 },
          { _id: 'v2', dialColour: 'black', price: 529500, stock: 0 },
        ],
        ratingCount: 0,
        sold: false,
      })
    )
    renderWithProviders(<RebornComparePage />, { url: '/reborn/compare' })

    await screen.findByRole('link', { name: 'Titan Neo Splash' })
    const row = async (label) => (await screen.findByRole('rowheader', { name: label })).closest('tr')
    expect(await row('Price')).toHaveTextContent('₹5,295 – ₹5,495')
    expect(await row('Strap')).toHaveTextContent('Metal, 22mm')
    expect(await row('Dial colours')).toHaveTextContent('Blue, Black')
    expect(await row('Warranty')).toHaveTextContent('24 months, brand warranty')
    expect(await row('Available')).toHaveTextContent('1 of 2 dial colours')
  })
})

describe('Promo tiles admin (M11 Part 2)', () => {
  it('checks the link, then adds a tile', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'a1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' } }))
    adminPromoTileApi.list.mockReturnValue(envelope([{ _id: 't1', title: 'Old tile', link: '/reborn', placement: 'reborn-home', position: 0, isActive: false }]))
    adminPromoTileApi.create.mockReturnValue(Promise.resolve({ success: true, message: 'Tile Casio week added', data: { _id: 't2' } }))
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/reborn/tiles" element={<PromoTilesPage />} />
        </Route>
      </Routes>,
      { url: '/admin/reborn/tiles' }
    )

    expect((await screen.findByRole('row', { name: /Old tile/ }))).toHaveTextContent('Off')
    await user.click(screen.getByRole('button', { name: 'Add tile' }))
    const dialog = screen.getByRole('dialog', { name: 'Add tile' })
    await user.type(within(dialog).getByLabelText('Title'), 'Casio week')
    await user.type(within(dialog).getByLabelText('Link'), 'javascript:alert(1)')
    await user.click(within(dialog).getByRole('button', { name: 'Add tile' }))
    expect(within(dialog).getByText('An address on this site (starting with /) or https')).toBeInTheDocument()
    expect(adminPromoTileApi.create).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText('Link'))
    await user.type(within(dialog).getByLabelText('Link'), '/reborn/brand/casio')
    await user.selectOptions(within(dialog).getByLabelText('Shown on'), 'reborn-new')
    await user.click(within(dialog).getByRole('button', { name: 'Add tile' }))
    await waitFor(() =>
      expect(adminPromoTileApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Casio week', link: '/reborn/brand/casio', placement: 'reborn-new', position: 4, tone: 'dark', isActive: true, startAt: null })
      )
    )
  })
})
