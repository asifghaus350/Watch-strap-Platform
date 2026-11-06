import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rebornApi } from '../../api/endpoints'
import { sectionOf } from '../../hooks/useSection'
import { envelope, renderWithProviders } from '../../test/render'
import Footer from './Footer'
import Header from './Header'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  catalogApi: { categories: vi.fn(), collections: vi.fn(), lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
  contentApi: { pages: vi.fn() },
  searchApi: { suggest: vi.fn() },
  rebornApi: { brands: vi.fn(), watches: vi.fn() },
}))

const { catalogApi, watchApi, contentApi } = await import('../../api/endpoints')

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  for (const list of ['categories', 'collections', 'lugWidths', 'materials', 'colors']) catalogApi[list].mockReturnValue(envelope([]))
  watchApi.brands.mockReturnValue(envelope([{ _id: 'b1', name: 'Seiko', slug: 'seiko', type: 'traditional' }]))
  contentApi.pages.mockReturnValue(envelope([]))
  rebornApi.brands.mockReturnValue(
    envelope([
      { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true, counts: { new: 6, vintage: 0 } },
      { _id: 'm2', name: 'HMT', slug: 'hmt', isAuthorised: false, counts: { new: 0, vintage: 3 } },
    ])
  )
})

const mainMenu = () => screen.getByRole('navigation', { name: 'Main' })

describe('Straps and Watches, one site (M11)', () => {
  it('knows the section from the address, and shared pages keep the last one', () => {
    expect(sectionOf('/')).toBe('straps')
    expect(sectionOf('/products/heritage')).toBe('straps')
    expect(sectionOf('/watches/seiko')).toBe('straps')
    expect(sectionOf('/reborn')).toBe('watches')
    expect(sectionOf('/reborn/watch/titan-neo')).toBe('watches')
    expect(sectionOf('/cart', 'watches')).toBe('watches')
    expect(sectionOf('/cart')).toBe('straps')
    expect(sectionOf('/shop', 'watches')).toBe('straps')
  })

  it('shows the strap menu, search and Find my strap in the strap shop', async () => {
    renderWithProviders(<Header />, { url: '/shop' })

    const tabs = screen.getByRole('navigation', { name: 'Shop' })
    expect(within(tabs).getByRole('link', { name: 'Straps' })).toHaveAttribute('aria-current', 'true')
    expect(within(tabs).getByRole('link', { name: 'Watches' })).toHaveAttribute('href', '/reborn')
    expect(within(mainMenu()).getByRole('button', { name: 'Strap type' })).toBeInTheDocument()
    expect(within(mainMenu()).getByRole('button', { name: 'Straps by watch' })).toBeInTheDocument()
    expect(within(mainMenu()).queryByRole('link', { name: 'All watches' })).not.toBeInTheDocument()
    expect(within(mainMenu()).getByRole('link', { name: 'All straps' })).toHaveAttribute('href', '/shop')
    expect(screen.getByRole('link', { name: 'Find my strap' })).toHaveAttribute('href', '/find-my-strap')
    expect(screen.getAllByRole('combobox', { name: 'Search straps' }).length).toBeGreaterThan(0)
    expect(rebornApi.brands).not.toHaveBeenCalled()
  })

  it('shows a lug width photo in the menu when the admin added one, else the size', async () => {
    const user = userEvent.setup()
    catalogApi.lugWidths.mockReturnValue(
      envelope([
        { _id: 'l20', value: 20, label: '20mm', image: 'https://res.cloudinary.com/demo/image/upload/v1/w20.webp' },
        { _id: 'l22', value: 22, label: '22mm', image: null },
      ])
    )
    renderWithProviders(<Header />, { url: '/shop' })

    await user.hover(within(mainMenu()).getByRole('button', { name: 'Lug width' }))
    const withPhoto = await screen.findByRole('link', { name: '20mm straps' })
    expect(withPhoto.querySelector('img')).toHaveAttribute('src', expect.stringContaining('w20.webp'))
    const plain = screen.getByRole('link', { name: '22mm straps' })
    expect(plain.querySelector('img')).toBeNull()
    expect(within(plain).getByText('22mm')).toBeInTheDocument()
  })

  it('shows material and colour photos in the menu when the admin added them', async () => {
    const user = userEvent.setup()
    catalogApi.materials.mockReturnValue(
      envelope([
        { _id: 'm1', name: 'Suede', slug: 'suede', image: 'https://res.cloudinary.com/demo/image/upload/v1/suede.webp' },
        { _id: 'm2', name: 'Nylon', slug: 'nylon', image: null },
      ])
    )
    catalogApi.colors.mockReturnValue(envelope([{ _id: 'c1', name: 'Tan', slug: 'tan', hexCode: '#C68E57', image: 'https://res.cloudinary.com/demo/image/upload/v1/tan.webp' }]))
    renderWithProviders(<Header />, { url: '/shop' })

    await user.hover(within(mainMenu()).getByRole('button', { name: 'Material' }))
    expect((await screen.findByRole('link', { name: 'Suede' })).querySelector('img')).toHaveAttribute('src', expect.stringContaining('suede.webp'))
    expect(screen.getByRole('link', { name: 'Nylon' }).querySelector('img')).toBeNull()

    await user.hover(within(mainMenu()).getByRole('button', { name: 'Colour' }))
    expect((await screen.findByRole('link', { name: 'Tan' })).querySelector('img')).toHaveAttribute('src', expect.stringContaining('tan.webp'))
  })

  it('shows the watch menu, watch search and Compare in Watch Reborn', async () => {
    const user = userEvent.setup()
    rebornApi.watches.mockReturnValue(
      envelope([{ _id: 'w1', name: 'Titan Neo Splash Blue', slug: 'titan-neo-splash-blue', condition: 'new', price: 549500, priceVaries: true, image: '' }])
    )
    renderWithProviders(<Header />, { url: '/reborn/new' })

    expect(within(screen.getByRole('navigation', { name: 'Shop' })).getByRole('link', { name: 'Watches' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: /Watch Reborn/ })).toHaveAttribute('href', '/reborn')
    const menu = mainMenu()
    expect(within(menu).getByRole('link', { name: 'All watches' })).toHaveAttribute('href', '/reborn/watches')
    expect(within(menu).getByRole('link', { name: 'Vintage' })).toHaveAttribute('href', '/reborn/vintage')
    expect(within(menu).getByRole('link', { name: 'Men' })).toHaveAttribute('href', '/reborn/watches?gender=men')
    expect(within(menu).queryByRole('button', { name: 'Strap type' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Find my strap' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Compare' })).toHaveAttribute('href', '/reborn/compare')

    await user.hover(within(menu).getByRole('button', { name: 'Brands' }))
    expect(await screen.findByRole('link', { name: 'Titan, 6 new' })).toHaveAttribute('href', '/reborn/brand/titan')
    expect(screen.getByRole('link', { name: 'HMT, 3 vintage' })).toHaveAttribute('href', '/reborn/brand/hmt')
    expect(screen.getByText('Vintage makers')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Shop all watches/ })).toHaveAttribute('href', '/reborn/watches')

    const [search] = screen.getAllByRole('combobox', { name: 'Search watches' })
    await user.type(search, 'tit')
    expect(await screen.findByRole('option', { name: /Titan Neo Splash Blue/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /^Titan\s*Authorised dealer/ })).toBeInTheDocument()
    expect(rebornApi.watches).toHaveBeenCalledWith({ search: 'tit', limit: 6 })
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/reborn/watches?search=tit'))
  })

  it('gives each section its own footer', async () => {
    const { unmount } = renderWithProviders(<Footer />, { url: '/shop' })
    const strapFooter = screen.getByRole('contentinfo')
    expect(within(strapFooter).getByRole('heading', { name: 'Find your fit' })).toBeInTheDocument()
    expect(within(strapFooter).getByRole('link', { name: 'All straps' })).toHaveAttribute('href', '/shop')
    expect(within(strapFooter).getByRole('link', { name: 'Shop watches' })).toHaveAttribute('href', '/reborn')
    expect(screen.queryByRole('region', { name: 'Why buy your watch here' })).not.toBeInTheDocument()
    unmount()

    renderWithProviders(<Footer />, { url: '/reborn/new' })
    const watchFooter = screen.getByRole('contentinfo')
    expect(within(watchFooter).getByText('Watch Reborn')).toBeInTheDocument()
    expect(within(watchFooter).getByRole('link', { name: 'Vintage watches' })).toHaveAttribute('href', '/reborn/vintage')
    expect(await within(watchFooter).findByRole('link', { name: 'Titan' })).toHaveAttribute('href', '/reborn/brand/titan')
    expect(within(watchFooter).getByRole('link', { name: 'HMT' })).toHaveAttribute('href', '/reborn/brand/hmt')
    expect(within(watchFooter).getByText('Vintage')).toBeInTheDocument()
    expect(within(watchFooter).getByRole('link', { name: /Find a matching strap/ })).toHaveAttribute('href', '/find-my-strap')
    expect(within(watchFooter).queryByRole('link', { name: 'All straps' })).not.toBeInTheDocument()
    expect(within(watchFooter).getByText('New arrivals and vintage finds, once a month')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Why buy your watch here' })).toHaveTextContent('Authorised dealer')
  })

  it('shows strap types as cards with their description, the browse links and Find my strap', async () => {
    const user = userEvent.setup()
    catalogApi.categories.mockImplementation((params) =>
      envelope(params?.type === 'strapType' ? [{ _id: 'c1', name: 'Leather Straps', slug: 'leather', description: 'Full-grain and padded' }] : [])
    )
    renderWithProviders(<Header />, { url: '/shop' })

    await user.hover(within(mainMenu()).getByRole('button', { name: 'Strap type' }))
    expect(await screen.findByRole('link', { name: 'Leather Straps, Full-grain and padded' })).toHaveAttribute('href', '/shop?category=leather')
    expect(screen.getByRole('link', { name: 'Shop all straps, Every strap in one place' })).toHaveAttribute('href', '/shop')
    expect(screen.getByRole('link', { name: 'Strap sets, Two straps, one price' })).toHaveAttribute('href', '/sets')
    expect(screen.getByRole('link', { name: /Not sure what fits/ })).toHaveAttribute('href', '/find-my-strap')
  })

  it('keeps the watch menu on the cart after shopping watches', () => {
    sessionStorage.setItem('ws_section', 'watches')
    renderWithProviders(<Header />, { url: '/cart' })
    expect(within(mainMenu()).getByRole('link', { name: 'All watches' })).toBeInTheDocument()
  })
})
