import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { cartApi, catalogApi, productApi, settingsApi, watchApi } from '../../api/endpoints'
import Footer from '../../components/layout/Footer'
import Header from '../../components/layout/Header'
import { DEFAULT_SETTINGS } from '../../config/site'
import { envelope, renderWithProviders } from '../../test/render'
import HomePage from './HomePage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  catalogApi: { categories: vi.fn(), collections: vi.fn(), lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  productApi: { list: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
}))

const settings = (overrides = {}) => ({ ...DEFAULT_SETTINGS, ...overrides })

beforeEach(() => {
  vi.clearAllMocks()
  for (const fn of Object.values(catalogApi)) fn.mockReturnValue(envelope([]))
  watchApi.brands.mockReturnValue(envelope([]))
  productApi.list.mockReturnValue(envelope([], { page: 1, limit: 4, total: 0, totalPages: 0 }))
})

describe('header shortcuts (C40)', () => {
  it('labels the track order, wishlist, account and cart icons', async () => {
    settingsApi.get.mockReturnValue(envelope(settings()))
    localStorage.setItem('ws_guest_cart', JSON.stringify([{ variantId: 'v1', quantity: 2 }]))
    cartApi.preview.mockReturnValue(envelope({ items: [{ variantId: 'v1', quantity: 2 }], summary: {} }))
    renderWithProviders(<Header />)

    expect(screen.getByRole('link', { name: 'Track order' })).toHaveAttribute('href', '/track-order')
    expect(screen.getByRole('link', { name: 'Wishlist' })).toHaveAttribute('href', '/account/wishlist')
    expect(screen.getByRole('button', { name: 'Account' })).toHaveTextContent('Account')
    expect(await screen.findByRole('link', { name: 'Cart, 2 items' })).toHaveTextContent('Cart')
    localStorage.removeItem('ws_guest_cart')
  })
})

describe('store settings on the storefront', () => {
  it('fills the free-delivery amount into the announcement bar and shows the store name', async () => {
    settingsApi.get.mockReturnValue(envelope(settings({ storeName: 'Strap House', freeShippingThreshold: 249900 })))
    renderWithProviders(<Header />)

    expect(await screen.findByText('Free delivery across India on orders over ₹2,499')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Strap House' })).toHaveAttribute('href', '/')
  })

  it('hides the announcement bar when it is switched off', async () => {
    settingsApi.get.mockReturnValue(envelope(settings({ storeName: 'Strap House', announcement: { isVisible: false, messages: ['Hidden'] } })))
    renderWithProviders(<Header />)

    await screen.findByRole('link', { name: 'Strap House' })
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument()
  })

  it('shows the contact details and social links in the footer', async () => {
    settingsApi.get.mockReturnValue(
      envelope(
        settings({
          supportEmail: 'help@strap.house',
          supportPhone: '+91 98450 12345',
          whatsappNumber: '9845012345',
          businessHours: '10 AM to 8 PM, every day',
          social: { instagram: 'https://instagram.com/strap', facebook: '', x: 'https://x.com/strap', youtube: '' },
        })
      )
    )
    renderWithProviders(<Footer />)

    expect(await screen.findByRole('link', { name: 'help@strap.house' })).toHaveAttribute('href', 'mailto:help@strap.house')
    expect(screen.getByRole('link', { name: '+91 98450 12345' })).toHaveAttribute('href', 'tel:+919845012345')
    const follow = screen.getByRole('list', { name: 'Follow us' })
    expect(within(follow).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Watch Strap Co. on Instagram',
      'Watch Strap Co. on X',
      'Chat with us on WhatsApp',
    ])
    expect(screen.getByRole('link', { name: 'Chat with us on WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919845012345\?text=/)
    // The store's hours sit under the email.
    expect(screen.getByText(/10 AM to 8 PM, every day/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Contact us' })).toBeInTheDocument()
  })

  it('draws the homepage sections in the saved order, with their headings, leaving hidden ones out', async () => {
    const sections = [...DEFAULT_SETTINGS.homepageSections]
    const [hero, , , lugWidths, , smart, craft] = sections
    settingsApi.get.mockReturnValue(
      envelope(
        settings({
          homepageSections: [
            { ...craft, title: 'Made around your watch' },
            { ...hero, title: 'Straps that fit, first time' },
            { ...lugWidths, isVisible: false },
            { ...smart, eyebrow: 'Smartwatch bands' },
          ],
        })
      )
    )
    catalogApi.lugWidths.mockReturnValue(envelope([{ _id: 'l20', label: '20mm', value: 20 }]))
    watchApi.brands.mockReturnValue(envelope([{ _id: 'b1', name: 'Apple', slug: 'apple', type: 'smart' }]))
    renderWithProviders(<HomePage />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Straps that fit, first time' })).toBeInTheDocument()
    const headings = await screen.findAllByRole('heading', { level: 2 })
    // The hero brings Find My Strap with it, right below.
    expect(headings.map((heading) => heading.textContent)).toEqual(['Made around your watch', 'Find my strap', 'Made for your smartwatch'])
    expect(screen.getByText('Smartwatch bands')).toBeInTheDocument()
    expect(screen.queryByText('Know your width? Start here.')).not.toBeInTheDocument()
    // Sections with no products to show stay out of the page entirely.
    expect(screen.queryByText('Best sellers')).not.toBeInTheDocument()
  })

  it('asks for the number of products each product section is set to show', async () => {
    settingsApi.get.mockReturnValue(
      envelope(settings({ homepageSections: [{ type: 'on_sale', title: 'On sale', eyebrow: 'Limited time', isVisible: true, order: 0, limit: 8 }] }))
    )
    renderWithProviders(<HomePage />)

    await vi.waitFor(() => expect(productApi.list).toHaveBeenCalledWith(expect.objectContaining({ onSale: 'true', limit: 8 })))
    expect(await screen.findByRole('heading', { level: 1, name: 'Watch Strap Co.' })).toHaveClass('sr-only')
  })
})
