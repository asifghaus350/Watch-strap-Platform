import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { cartApi, deliveryApi, rebornApi, reviewApi, settingsApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import RebornWatchPage from './RebornWatchPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  rebornApi: { watch: vi.fn() },
  deliveryApi: { estimate: vi.fn() },
  reviewApi: { forProduct: vi.fn() },
  wishlistApi: { get: vi.fn() },
  stockAlertApi: { create: vi.fn() },
  promotionApi: { live: vi.fn() },
  settingsApi: { get: vi.fn() },
}))

const strap = { _id: 's1', name: 'Classic Tan Leather', slug: 'classic-tan', image: '', fromPrice: 99900, inStock: true, matchingVariantIds: ['sv20'] }

const newWatch = (overrides = {}) => ({
  _id: 'w1',
  kind: 'watch',
  name: 'Titan Neo Splash',
  slug: 'titan-neo-splash',
  description: 'A sporty quartz watch.',
  shortDescription: 'Sunray dial, steel bracelet.',
  images: ['https://example.com/neo.png'],
  condition: 'new',
  ratingAvg: 0,
  ratingCount: 0,
  maker: { _id: 'm1', name: 'Titan', slug: 'titan', isAuthorised: true },
  watch: {
    referenceNumber: '1730KM01',
    gender: 'men',
    movement: 'quartz',
    caseSizeMm: 42,
    strapMaterial: 'metal',
    lugWidthId: { label: '22mm' },
    warrantyMonths: 24,
    countryOfOrigin: 'India',
    functions: ['day-date'],
    vintage: null,
  },
  variants: [
    { _id: 'v-blue', sku: 'NEO-BLU', dialColour: 'blue', price: 549500, compareAtPrice: 599500, stock: 4 },
    { _id: 'v-black', sku: 'NEO-BLK', dialColour: 'black', price: 529500, compareAtPrice: null, stock: 0 },
  ],
  inStock: true,
  sold: false,
  soldAt: null,
  boughtThisWeek: null,
  straps: { items: [strap], total: 7, lugWidth: { label: '22mm' }, link: '/shop?lugWidth=22mm' },
  recommended: [],
  alsoBought: { watches: [], straps: [] },
  ...overrides,
})

const open = (url = '/reborn/watch/titan-neo-splash') =>
  renderWithProviders(
    <Routes>
      <Route path="/reborn/watch/:slug" element={<RebornWatchPage />} />
      <Route path="/checkout" element={<p>Checkout page</p>} />
    </Routes>,
    { url }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  // Settings never arrive unless a test says so: the page uses the defaults.
  settingsApi.get.mockReturnValue(new Promise(() => {}))
  document.head.querySelectorAll('script[type="application/ld+json"]').forEach((node) => node.remove())
  reviewApi.forProduct.mockReturnValue(envelope({ summary: { average: 0, count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } }, items: [] }, { page: 1, limit: 5, total: 0, totalPages: 0 }))
  cartApi.preview.mockImplementation((items) =>
    envelope({ items: items.map((item) => ({ ...item, issue: null, maxQuantity: 4, unitPrice: 549500, lineTotal: 549500 * item.quantity })), subtotal: 549500, total: 549500 })
  )
})

describe('Watch page (M11 Part 3)', () => {
  it('shows brand, reference, price with MRP and % off, and changes the dial colour', async () => {
    const user = userEvent.setup()
    rebornApi.watch.mockReturnValue(envelope(newWatch()))
    open()

    expect(await screen.findByRole('heading', { level: 1, name: 'Titan Neo Splash' })).toBeInTheDocument()
    expect(screen.getByText("Ref. 1730KM01 · Men's watch")).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Titan' })[0]).toHaveAttribute('href', '/reborn/brand/titan')
    expect(screen.getByText('₹5,495')).toBeInTheDocument()
    expect(screen.getByText('8% off')).toBeInTheDocument()
    expect(screen.getByText(/Inclusive of all taxes/)).toBeInTheDocument()
    const promises = screen.getByRole('list', { name: 'Our promises' })
    expect(promises).toHaveTextContent('24-MonthBrand warranty')
    expect(promises).toHaveTextContent('AuthorisedDealer')
    expect(screen.getByText('In stock, ready to ship')).toBeInTheDocument()

    // The black dial is out of stock: picking it says so and offers an alert.
    await user.click(screen.getByRole('button', { name: 'Black, out of stock' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/reborn/watch/titan-neo-splash?variant=v-black')
    expect(screen.getByText('₹5,295')).toBeInTheDocument()
    expect(screen.getByText('Out of stock')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buy now' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Email me when it is back' })).toBeInTheDocument()

    // The details fold: the description open, the rest a click away.
    expect(screen.getByRole('button', { name: 'Product description' })).toHaveAttribute('aria-expanded', 'true')
    const specsButton = screen.getByRole('button', { name: 'Specifications' })
    expect(specsButton).toHaveAttribute('aria-expanded', 'false')
    await user.click(specsButton)
    const specs = screen.getByRole('region', { name: 'Specifications' })
    expect(specs).toBeVisible()
    expect(specs).toHaveTextContent('Lug width22mm')
    expect(specs).toHaveTextContent('Dial colourBlack')
    await user.click(screen.getByRole('button', { name: 'More information' }))
    const more = screen.getByRole('region', { name: 'More information' })
    expect(more).toHaveTextContent('Country of originIndia')
    expect(more).toHaveTextContent('Net quantity1 watch')
  })

  it('selects the dial colour of a photo picked in the gallery, and opens on that photo', async () => {
    const user = userEvent.setup()
    rebornApi.watch.mockReturnValue(
      envelope(
        newWatch({
          images: ['https://example.com/blue-1.png', 'https://example.com/black-1.png', 'https://example.com/box.png'],
          variants: [
            { _id: 'v-blue', sku: 'NEO-BLU', dialColour: 'blue', price: 549500, compareAtPrice: 599500, stock: 4, images: ['https://example.com/blue-1.png'] },
            { _id: 'v-black', sku: 'NEO-BLK', dialColour: 'black', price: 529500, compareAtPrice: null, stock: 2, images: ['https://example.com/black-1.png'] },
          ],
        })
      )
    )
    open()

    const photos = await screen.findByRole('list', { name: 'Photos' })
    // A photo shared by every dial (the box) only changes the photo.
    await user.click(within(photos).getByRole('button', { name: 'Show photo 3 of 3' }))
    expect(screen.getByTestId('location')).not.toHaveTextContent('variant=')

    // The cheaper black dial opens first; the blue dial's photo selects blue.
    expect(screen.getByRole('button', { name: 'Black' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(photos).getByRole('button', { name: 'Show the Blue dial' }))
    expect(screen.getByTestId('location')).toHaveTextContent('variant=v-blue')
    expect(screen.getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('₹5,495')).toBeInTheDocument()
    const shown = within(await screen.findByRole('list', { name: 'Photos' })).getByRole('button', { current: true })
    expect(shown.querySelector('img')).toHaveAttribute('src', 'https://example.com/blue-1.png')
  })

  it('leads to the straps that fit, and Buy now goes to checkout', async () => {
    const user = userEvent.setup()
    rebornApi.watch.mockReturnValue(envelope(newWatch()))
    open()

    const straps = await screen.findByRole('region', { name: 'Straps that fit this watch' })
    expect(within(straps).getByRole('link', { name: 'Classic Tan Leather' })).toHaveAttribute('href', '/products/classic-tan?variant=sv20')
    expect(screen.getByRole('link', { name: 'See every strap that fits (7)' })).toHaveAttribute('href', '/shop?lugWidth=22mm')
    expect(screen.getByText(/All 22mm lug width, standard spring bars/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Buy now' }))
    expect(await screen.findByText('Checkout page')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('ws_guest_cart'))).toEqual([{ variantId: 'v-blue', quantity: 1 }])
  })

  it('says online payment is coming soon when the watch is above the cash on delivery limit (M10 Part 4)', async () => {
    rebornApi.watch.mockReturnValue(envelope(newWatch()))
    settingsApi.get.mockReturnValue(envelope({ codLimit: 500000, features: { onlinePayment: null } }))
    open()

    expect(await screen.findByText(/Cash on delivery is available on orders up to ₹5,000, and online payment is coming soon/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Contact us to buy this watch' })).toHaveAttribute('href', '/contact')
    expect(screen.queryByRole('button', { name: 'Buy now' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add to cart/ })).not.toBeInTheDocument()
  })

  it('tells search engines the brand, model number, condition and price', async () => {
    rebornApi.watch.mockReturnValue(envelope(newWatch()))
    open()
    await screen.findByRole('heading', { level: 1, name: 'Titan Neo Splash' })
    await waitFor(() => expect(document.head.querySelector('script[type="application/ld+json"]')).not.toBeNull())
    const data = JSON.parse(document.head.querySelector('script[type="application/ld+json"]').textContent)
    expect(data).toMatchObject({
      '@type': 'Product',
      brand: { '@type': 'Brand', name: 'Titan' },
      mpn: '1730KM01',
      offers: { lowPrice: '5295.00', highPrice: '5495.00', priceCurrency: 'INR', itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/InStock' },
    })
  })

  it('checks delivery to a PIN code', async () => {
    const user = userEvent.setup()
    rebornApi.watch.mockReturnValue(envelope(newWatch()))
    deliveryApi.estimate.mockReturnValue(
      envelope({ pin: '560001', zone: 'metro', dispatchOn: '2026-10-19', deliveryDays: { min: 2, max: 3 }, deliverFrom: '2026-10-21', deliverBy: '2026-10-22' })
    )
    open()

    const box = await screen.findByRole('region', { name: 'Check delivery' })
    await user.type(within(box).getByLabelText('PIN code'), '0123')
    await user.click(within(box).getByRole('button', { name: 'Check' }))
    expect(within(box).getByText('Enter a valid 6-digit PIN code')).toBeInTheDocument()
    expect(deliveryApi.estimate).not.toHaveBeenCalled()

    await user.clear(within(box).getByLabelText('PIN code'))
    await user.type(within(box).getByLabelText('PIN code'), '560001')
    await user.click(within(box).getByRole('button', { name: 'Check' }))
    expect(await within(box).findByText(/Dispatch by/)).toHaveTextContent('Dispatch by Mon 19 Oct · delivered Wed 21 Oct – Thu 22 Oct (2 to 3 days to 560001)')
    expect(localStorage.getItem('ws_pin')).toBe('560001')
  })

  it('shows a sold vintage piece with its condition report and no buy buttons', async () => {
    rebornApi.watch.mockReturnValue(
      envelope(
        newWatch({
          name: '1982 HMT Pilot',
          condition: 'vintage',
          maker: { _id: 'm2', name: 'HMT', slug: 'hmt', isAuthorised: false },
          watch: {
            gender: 'men',
            movement: 'hand-wound',
            caseSizeMm: 35,
            strapMaterial: 'leather',
            warrantyMonths: 6,
            vintage: {
              year: 1982,
              grade: 'good',
              conditionReport: 'Hairline scratches on the crystal.',
              boxAndPapers: 'none',
              accuracy: '+12 s/day',
              flawPhotos: [{ url: 'https://example.com/flaw.png', caption: 'Mark at 4 o’clock' }],
            },
          },
          variants: [{ _id: 'v1', sku: 'VIN-002', dialColour: 'black', price: 950000, compareAtPrice: null, stock: 0 }],
          inStock: false,
          sold: true,
          soldAt: '2026-10-14T10:00:00.000Z',
          straps: null,
        })
      )
    )
    open('/reborn/watch/1982-hmt-pilot')

    expect(await screen.findByRole('heading', { level: 1, name: '1982 HMT Pilot' })).toBeInTheDocument()
    expect(screen.getByText('Vintage, 1982')).toBeInTheDocument()
    expect(screen.getByText('Sold on Wed 14 Oct')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add to cart' })).not.toBeInTheDocument()
    expect(screen.getByText(/This piece has found a new home/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Check delivery' })).not.toBeInTheDocument()

    const report = screen.getByRole('region', { name: 'Condition report' })
    expect(report).toHaveTextContent('Grade: Good')
    expect(report).toHaveTextContent('Visible wear consistent with age; every flaw photographed.')
    expect(report).toHaveTextContent('Hairline scratches on the crystal.')
    expect(report).toHaveTextContent('Box and papersWatch only')
    expect(within(report).getByRole('img', { name: 'Mark at 4 o’clock' })).toBeInTheDocument()
  })

  it('says when a watch does not exist', async () => {
    rebornApi.watch.mockReturnValue(Promise.reject(Object.assign(new Error('Watch not found'), { status: 404 })))
    open('/reborn/watch/rolex')
    expect(await screen.findByRole('heading', { level: 1, name: 'Watch not found' })).toBeInTheDocument()
  })
})
