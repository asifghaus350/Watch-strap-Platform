import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { authApi, compatibilityApi, contentApi, newsletterApi, reviewApi, settingsApi, watchApi } from '../../api/endpoints'
import MegaMenu from '../../components/layout/MegaMenu'
import { DEFAULT_SETTINGS } from '../../config/site'
import { useAuth } from '../../context/AuthContext'
import { useMenu } from '../../hooks/useMenu'
import { envelope, renderWithProviders } from '../../test/render'
import ProfilePage from './account/ProfilePage'
import HomePage from './HomePage'
import { WatchesIndexPage, WatchPage } from './WatchPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn(), uploadAvatar: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  wishlistApi: { get: vi.fn(() => Promise.resolve({ success: true, data: [] })) },
  settingsApi: { get: vi.fn() },
  catalogApi: { categories: vi.fn(), collections: vi.fn(), lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  productApi: { list: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
  compatibilityApi: { search: vi.fn() },
  contentApi: { pages: vi.fn() },
  reviewApi: { highlights: vi.fn() },
  newsletterApi: { subscribe: vi.fn() },
}))

const { catalogApi, productApi } = await import('../../api/endpoints')

const brands = [
  { _id: 'b1', name: 'Apple', slug: 'apple', type: 'smart', compatibilityMode: 'explicit' },
  { _id: 'b2', name: 'Seiko', slug: 'seiko', type: 'traditional', compatibilityMode: 'lugWidth' },
]

const card = (slug, name) => ({ _id: slug, slug, name, image: '', fromPrice: 249900, inStock: true, matchingVariantIds: [] })
const found = (items) => envelope({ mode: 'lugWidth', resolved: {}, items, suggestions: [] }, { page: 1, limit: 12, total: items.length, totalPages: 1 })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  settingsApi.get.mockReturnValue(envelope(DEFAULT_SETTINGS))
  for (const fn of Object.values(catalogApi)) fn.mockReturnValue(envelope([]))
  productApi.list.mockReturnValue(envelope([], { page: 1, limit: 4, total: 0, totalPages: 0 }))
  watchApi.brands.mockReturnValue(envelope(brands))
  contentApi.pages.mockReturnValue(envelope([]))
  reviewApi.highlights.mockReturnValue(envelope({ summary: { count: 0, average: 0 }, items: [] }))
})

describe('watch pages', () => {
  it('lists every brand, smartwatches first', async () => {
    renderWithProviders(<WatchesIndexPage />, { url: '/watches' })

    expect(await screen.findByRole('link', { name: 'Apple' })).toHaveAttribute('href', '/watches/apple')
    expect(screen.getByRole('link', { name: 'Seiko' })).toHaveAttribute('href', '/watches/seiko')
  })

  it('shows the series of a lug-width brand and asks for the model before listing straps', async () => {
    watchApi.series.mockReturnValue(envelope([{ _id: 's1', name: 'Presage', slug: 'presage' }]))
    renderWithProviders(<WatchPage />, { url: '/watches/seiko', path: '/watches/:brand' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Seiko straps' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Presage' })).toHaveAttribute('href', '/watches/seiko/presage')
    expect(compatibilityApi.search).not.toHaveBeenCalled()
  })

  it('lists the straps for a model with its lug width', async () => {
    watchApi.series.mockReturnValue(envelope([{ _id: 's1', name: 'Presage', slug: 'presage' }]))
    watchApi.models.mockReturnValue(envelope([{ _id: 'm1', name: 'Cocktail Time', slug: 'cocktail-time' }]))
    watchApi.sizes.mockReturnValue(envelope([{ _id: 'z1', label: '40.5mm', lugWidthId: { label: '20mm' } }]))
    compatibilityApi.search.mockReturnValue(found([card('heritage', 'Heritage Leather')]))
    renderWithProviders(<WatchPage />, { url: '/watches/seiko/presage/cocktail-time', path: '/watches/:brand/:series/:model' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Seiko Presage Cocktail Time straps' })).toBeInTheDocument()
    expect(await screen.findByText(/has 20mm lugs/)).toBeInTheDocument()
    expect(await screen.findByText('Heritage Leather')).toBeInTheDocument()
    expect(compatibilityApi.search).toHaveBeenCalledWith(
      expect.objectContaining({ brand: 'seiko', series: 'presage', model: 'cocktail-time', size: '40.5mm', page: 1 })
    )
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Presage' })).toHaveAttribute('href', '/watches/seiko/presage')
    expect(screen.getByRole('link', { name: /Refine/ })).toHaveAttribute(
      'href',
      '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm'
    )
  })

  it('lists smartwatch bands right away at brand level', async () => {
    watchApi.series.mockReturnValue(envelope([{ _id: 's9', name: 'Apple Watch Series 9', slug: 'series-9' }]))
    compatibilityApi.search.mockReturnValue(found([card('sport-band', 'Sport Band')]))
    renderWithProviders(<WatchPage />, { url: '/watches/apple', path: '/watches/:brand' })

    expect(await screen.findByText('Sport Band')).toBeInTheDocument()
    expect(compatibilityApi.search).toHaveBeenCalledWith(expect.objectContaining({ brand: 'apple' }))
  })

  it('says when the watch does not exist', async () => {
    renderWithProviders(<WatchPage />, { url: '/watches/rolex', path: '/watches/:brand' })
    expect(await screen.findByRole('heading', { name: 'Watch not found' })).toBeInTheDocument()
  })
})

describe('homepage reviews and newsletter', () => {
  it('shows the store rating and the latest reviews', async () => {
    reviewApi.highlights.mockReturnValue(
      envelope({
        summary: { count: 12, average: 4.6 },
        items: [{ _id: 'r1', rating: 5, title: 'Perfect fit', content: 'Snug and soft.', author: 'Asha R.', product: { name: 'Heritage', slug: 'heritage' } }],
      })
    )
    renderWithProviders(<HomePage />)

    expect(await screen.findByText('Perfect fit')).toBeInTheDocument()
    expect(screen.getByText('4.6 out of 5')).toBeInTheDocument()
    expect(screen.getByText(/12 verified reviews/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Heritage' })).toHaveAttribute('href', '/products/heritage')
  })

  it('hides the reviews section while there are none', async () => {
    renderWithProviders(<HomePage />)
    await screen.findByRole('heading', { name: 'New straps and offers, once a month' })
    expect(screen.queryByRole('heading', { name: 'What customers say' })).not.toBeInTheDocument()
  })

  it('subscribes to the newsletter', async () => {
    const user = userEvent.setup()
    newsletterApi.subscribe.mockResolvedValue({ success: true, message: 'Thanks for subscribing', data: {} })
    renderWithProviders(<HomePage />)

    const input = await screen.findByLabelText('Email address')
    await user.type(input, 'nope')
    await user.click(screen.getByRole('button', { name: 'Subscribe' }))
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(newsletterApi.subscribe).not.toHaveBeenCalled()

    await user.clear(input)
    await user.type(input, 'reader@example.com')
    await user.click(screen.getByRole('button', { name: 'Subscribe' }))
    expect(await screen.findByText('Thanks for subscribing')).toBeInTheDocument()
    expect(newsletterApi.subscribe).toHaveBeenCalledWith('reader@example.com', 'homepage')
  })
})

describe('brand guides in the menu', () => {
  function Menu() {
    return <MegaMenu sections={useMenu()} />
  }

  it('lists guide pages next to the watch brands', async () => {
    const user = userEvent.setup()
    contentApi.pages.mockReturnValue(
      envelope([
        { _id: 'p1', title: 'Seiko strap guide', slug: 'seiko-strap-guide', placement: 'guide' },
        { _id: 'p2', title: 'Returns', slug: 'returns', placement: 'policy' },
      ])
    )
    renderWithProviders(<Menu />)

    await waitFor(() => expect(contentApi.pages).toHaveBeenCalled())
    await user.hover(screen.getByRole('button', { name: 'Straps by watch' }))
    expect(await screen.findByText('Brand guides')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Seiko strap guide' })).toHaveAttribute('href', '/pages/seiko-strap-guide')
    expect(screen.queryByRole('link', { name: 'Returns' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Seiko' })).toHaveAttribute('href', '/watches/seiko')
    expect(screen.getByRole('link', { name: 'All watch brands' })).toHaveAttribute('href', '/watches')
  })
})

describe('profile page', () => {
  function SignedIn() {
    const { user } = useAuth()
    return user ? <ProfilePage /> : null
  }

  const signIn = (user) => {
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user }))
  }

  it('asks for the current password before changing the email', async () => {
    const user = userEvent.setup()
    signIn({ _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', hasPassword: true })
    authApi.updateProfile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha.rao@example.com', hasPassword: true } }))
    renderWithProviders(<SignedIn />)

    const email = await screen.findByLabelText('Email')
    // Only the change-password form asks for it until the email changes.
    expect(screen.getAllByLabelText('Current password', { exact: true })).toHaveLength(1)
    await user.clear(email)
    await user.type(email, 'asha.rao@example.com')
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    expect(screen.getByText('Enter your current password to change your email')).toBeInTheDocument()

    const [detailsPassword] = screen.getAllByLabelText('Current password', { exact: true })
    expect(detailsPassword).toHaveAttribute('id', 'profile-current-password')
    await user.type(detailsPassword, 'Customer@123')
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    await waitFor(() =>
      expect(authApi.updateProfile).toHaveBeenCalledWith({ email: 'asha.rao@example.com', currentPassword: 'Customer@123' })
    )
    expect(await screen.findByText('Details saved')).toBeInTheDocument()
  })

  it('lets a mobile-only account set its first password', async () => {
    const user = userEvent.setup()
    signIn({ _id: 'u2', name: 'Meera Iyer', phone: '9845012345', phoneVerifiedAt: '2026-10-08', hasPassword: false })
    authApi.changePassword.mockReturnValue(envelope({ user: { _id: 'u2', name: 'Meera Iyer', phone: '9845012345' }, token: 'jwt2' }))
    renderWithProviders(<SignedIn />)

    expect(await screen.findByRole('heading', { name: 'Set a password' })).toBeInTheDocument()
    expect(screen.getByText('+91 98450 12345')).toBeInTheDocument()
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('New password'), 'FirstPass123')
    await user.type(screen.getByLabelText('Confirm new password'), 'FirstPass12')
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    expect(screen.getByText('The passwords do not match')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Confirm new password'), '3')
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    await waitFor(() => expect(authApi.changePassword).toHaveBeenCalledWith({ newPassword: 'FirstPass123' }))
    expect(await screen.findByText('Password set')).toBeInTheDocument()
    expect(localStorage.getItem('ws_token')).toBe('jwt2')
  })

  it('shows a refused photo', async () => {
    const user = userEvent.setup({ applyAccept: false })
    signIn({ _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', hasPassword: true })
    authApi.uploadAvatar.mockRejectedValue(new ApiError('Image storage is not reachable. Please try again.', 502))
    renderWithProviders(<SignedIn />)

    const picker = await screen.findByLabelText('Choose a profile photo')
    await user.upload(picker, new File(['x'], 'me.gif', { type: 'image/gif' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPG, PNG or WebP photo')

    await user.upload(picker, new File(['x'], 'me.png', { type: 'image/png' }))
    expect(await screen.findByText('Image storage is not reachable. Please try again.')).toBeInTheDocument()
  })
})
