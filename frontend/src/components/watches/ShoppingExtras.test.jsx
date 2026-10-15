import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, catalogApi, myWatchesApi, productApi, searchApi, watchApi } from '../../api/endpoints'
import MyWatchesPage from '../../pages/customer/account/MyWatchesPage'
import { envelope, renderWithProviders } from '../../test/render'
import { MAX_RECENT, readRecent, rememberViewed } from '../../utils/recentlyViewed'
import SearchBox from '../layout/SearchBox'
import RecentlyViewed from '../product/RecentlyViewed'
import MyWatchFit from './MyWatchFit'
import YourWatches from './YourWatches'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  wishlistApi: { get: vi.fn(() => Promise.resolve({ success: true, data: [] })) },
  catalogApi: { lugWidths: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
  productApi: { list: vi.fn() },
  searchApi: { suggest: vi.fn() },
  myWatchesApi: { list: vi.fn(), add: vi.fn(), rename: vi.fn(), remove: vi.fn(), fits: vi.fn() },
}))

const SEIKO = {
  _id: 'w1',
  nickname: 'Daily',
  label: 'Seiko Presage Cocktail Time 40.5mm',
  brand: { slug: 'seiko', compatibilityMode: 'lugWidth' },
  lugWidth: { label: '20mm' },
  finder: { brand: 'seiko', series: 'presage', model: 'cocktail-time', size: '40.5mm' },
  available: true,
}
const VINTAGE = { _id: 'w2', nickname: '', label: 'Watch with 19mm lugs', lugWidth: { label: '19mm' }, finder: { lugWidth: '19mm' }, available: true }

const id = (n) => String(n).padStart(24, 'a')

const signIn = () => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', emailVerifiedAt: '2026-10-01' } }))
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  catalogApi.lugWidths.mockReturnValue(envelope([{ _id: 'l19', label: '19mm' }, { _id: 'l20', label: '20mm' }]))
  watchApi.brands.mockReturnValue(envelope([]))
  myWatchesApi.list.mockReturnValue(envelope([SEIKO, VINTAGE]))
})

describe('search suggestions', () => {
  beforeEach(() => {
    searchApi.suggest.mockReturnValue(
      envelope({
        query: 'pres',
        watches: [{ kind: 'series', label: 'Seiko Presage', brand: 'seiko', series: 'presage' }],
        lugWidths: [],
        categories: [],
        products: [{ _id: 'p1', name: 'Presto Leather', slug: 'presto-leather', image: 'x.jpg', fromPrice: 249900 }],
      })
    )
  })

  it('suggests watches and straps while typing and opens one with the keyboard', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SearchBox id="search" />)

    const input = screen.getByRole('combobox', { name: 'Search straps' })
    await user.type(input, 'pres')
    const list = await screen.findByRole('listbox', { name: 'Search suggestions' })
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(3))
    expect(searchApi.suggest).toHaveBeenCalledWith('pres', expect.anything())
    expect(within(list).getByText('Seiko Presage')).toBeInTheDocument()
    expect(within(list).getByText('From ₹2,499')).toBeInTheDocument()
    expect(within(list).getByText('Search for “pres”')).toBeInTheDocument()

    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(input).toHaveAttribute('aria-activedescendant', within(list).getAllByRole('option')[1].id)
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/products/presto-leather')
  })

  it('offers the corrected words when nothing matched what was typed (C39)', async () => {
    const user = userEvent.setup()
    searchApi.suggest.mockReturnValue(
      envelope({
        query: 'lether',
        didYouMean: 'leather',
        watches: [],
        lugWidths: [],
        categories: [{ _id: 'c1', name: 'Leather', slug: 'leather' }],
        products: [],
      })
    )
    renderWithProviders(<SearchBox id="search" />)

    await user.type(screen.getByRole('combobox', { name: 'Search straps' }), 'lether')
    const list = await screen.findByRole('listbox', { name: 'Search suggestions' })
    const option = await within(list).findByText('Did you mean “leather”?')
    await user.click(option)
    expect(screen.getByTestId('location')).toHaveTextContent('/shop?search=leather')
  })

  it('searches the shop on Enter, and Escape closes the list', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SearchBox id="search" />)

    const input = screen.getByRole('combobox', { name: 'Search straps' })
    await user.type(input, 'pres')
    await screen.findAllByRole('option')
    await user.keyboard('{Escape}')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/shop?search=pres')
  })

  it('waits for two letters', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SearchBox id="search" />)
    await user.type(screen.getByRole('combobox', { name: 'Search straps' }), 'p')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(searchApi.suggest).not.toHaveBeenCalled()
  })
})

describe('My Watches', () => {
  it('lists saved watches with a Find straps link, and adds one by lug width', async () => {
    const user = userEvent.setup()
    signIn()
    myWatchesApi.add.mockReturnValue(envelope({ ...VINTAGE, label: 'Watch with 20mm lugs' }))
    renderWithProviders(<MyWatchesPage />)

    expect(await screen.findByText('Seiko Presage Cocktail Time 40.5mm', { selector: 'p' })).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'Find straps' })
    expect(links[0]).toHaveAttribute('href', '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm')
    expect(links[1]).toHaveAttribute('href', '/find-my-strap?by=width&lugWidth=19mm')

    await user.click(screen.getAllByRole('button', { name: 'Add a watch' })[0])
    const dialog = screen.getByRole('dialog', { name: 'Add a watch' })
    await user.click(within(dialog).getByRole('button', { name: 'Not listed: lug width' }))
    expect(within(dialog).getByRole('button', { name: 'Save watch' })).toBeDisabled()
    await user.selectOptions(await within(dialog).findByLabelText('Lug width'), '20mm')
    await user.type(within(dialog).getByLabelText('Nickname (optional)'), 'Vintage')
    await user.click(within(dialog).getByRole('button', { name: 'Save watch' }))

    await waitFor(() => expect(myWatchesApi.add).toHaveBeenCalledWith({ lugWidth: '20mm', nickname: 'Vintage' }))
    expect(await screen.findByText('Watch with 20mm lugs saved')).toBeInTheDocument()
  })

  it('offers saved watches in Find My Strap and saves the one on screen', async () => {
    const user = userEvent.setup()
    signIn()
    myWatchesApi.add.mockReturnValue(envelope({ ...SEIKO, _id: 'w3', label: 'Apple Series 9' }))
    renderWithProviders(<YourWatches selection={{ brand: 'apple', series: 'series-9' }} canSave />)

    expect(await screen.findByRole('link', { name: 'Daily' })).toHaveAttribute('href', expect.stringContaining('brand=seiko'))
    await user.click(screen.getByRole('button', { name: 'Save this watch' }))
    await waitFor(() => expect(myWatchesApi.add).toHaveBeenCalledWith({ brand: 'apple', series: 'series-9' }))
  })

  it('marks the saved watch that is on screen', async () => {
    signIn()
    renderWithProviders(<YourWatches selection={SEIKO.finder} canSave />)
    expect(await screen.findByText('Saved in My Watches')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Daily' })).toHaveAttribute('aria-current', 'true')
  })

  it('says on a product page whether the strap fits each saved watch', async () => {
    signIn()
    myWatchesApi.fits.mockReturnValue(
      envelope([
        { watch: SEIKO, fits: true },
        { watch: VINTAGE, fits: false },
        { watch: { ...VINTAGE, _id: 'w4', label: 'Seiko', nickname: '' }, fits: null },
      ])
    )
    renderWithProviders(<MyWatchFit variantId="v1" />)

    const box = await screen.findByRole('region', { name: 'Your watches' })
    const rows = within(box).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Daily · Seiko Presage Cocktail Time 40.5mmFits')
    expect(rows[1]).toHaveTextContent('Does not fit')
    expect(rows[2]).toHaveTextContent('Lug width not known')
  })
})

describe('recently viewed', () => {
  it('keeps the newest twelve straps, newest first, without repeats', () => {
    for (let n = 1; n <= 14; n += 1) rememberViewed(id(n))
    rememberViewed(id(5))
    const ids = readRecent()
    expect(ids).toHaveLength(MAX_RECENT)
    expect(ids[0]).toBe(id(5))
    expect(ids.filter((value) => value === id(5))).toHaveLength(1)
  })

  it('shows them in that order, leaving out the strap on screen', async () => {
    rememberViewed(id(1))
    rememberViewed(id(2))
    rememberViewed(id(3))
    productApi.list.mockReturnValue(
      envelope([
        { _id: id(1), slug: 'one', name: 'Strap One', fromPrice: 100000, inStock: true, matchingVariantIds: [] },
        { _id: id(2), slug: 'two', name: 'Strap Two', fromPrice: 100000, inStock: true, matchingVariantIds: [] },
      ])
    )
    renderWithProviders(<RecentlyViewed excludeId={id(3)} />)

    const section = await screen.findByRole('region', { name: 'Recently viewed' })
    expect(productApi.list).toHaveBeenCalledWith({ ids: `${id(2)},${id(1)}`, limit: 2 })
    const names = within(section).getAllByText(/^Strap /).map((node) => node.textContent)
    expect(names).toEqual(['Strap Two', 'Strap One'])
  })

  it('is hidden when nothing was viewed', () => {
    renderWithProviders(<RecentlyViewed />)
    expect(productApi.list).not.toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: 'Recently viewed' })).not.toBeInTheDocument()
  })
})
