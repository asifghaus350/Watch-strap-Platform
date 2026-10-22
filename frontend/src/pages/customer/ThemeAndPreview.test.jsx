import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { bundleApi, productApi, promotionApi, reviewApi } from '../../api/endpoints'
import StrapPreview from '../../components/product/StrapPreview'
import { ThemeSelect, ThemeToggle } from '../../components/layout/ThemeToggle'
import { envelope, renderWithProviders } from '../../test/render'
import { applyTheme, readChoice, resolveTheme, setChoice } from '../../theme/theme'
import { caseShapeFor, isDark, shade, strapWidthMm, textureFor } from '../../utils/strapPreview'
import ProductPage from './ProductPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  productApi: { bySlug: vi.fn(), list: vi.fn(), variantFits: vi.fn() },
  promotionApi: { live: vi.fn() },
  bundleApi: { list: vi.fn() },
  reviewApi: { forProduct: vi.fn() },
  wishlistApi: { get: vi.fn() },
  stockAlertApi: { create: vi.fn() },
  myWatchesApi: { fits: vi.fn() },
}))

/** The device setting: dark or light. */
const deviceTheme = (dark) => {
  const listeners = new Set()
  window.matchMedia = vi.fn(() => ({
    matches: dark,
    addEventListener: (type, listener) => listeners.add(listener),
    removeEventListener: (type, listener) => listeners.delete(listener),
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  deviceTheme(false)
  document.head.innerHTML = '<meta name="theme-color" content="#22362c">'
  delete document.documentElement.dataset.theme
})

afterEach(() => {
  delete window.matchMedia
})

describe('theme', () => {
  it('follows the device until the customer chooses, and remembers the choice', () => {
    deviceTheme(true)
    expect(readChoice()).toBe('system')
    expect(resolveTheme()).toBe('dark')

    setChoice('light')
    expect(localStorage.getItem('ws_theme')).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')

    setChoice('system')
    expect(localStorage.getItem('ws_theme')).toBeNull()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#141311')
  })

  it('switches from the header button and the footer menu', async () => {
    const user = userEvent.setup()
    applyTheme()
    renderWithProviders(
      <>
        <ThemeToggle />
        <ThemeSelect />
      </>
    )

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
    expect(screen.getByLabelText('Theme')).toHaveValue('dark')

    await user.selectOptions(screen.getByLabelText('Theme'), 'system')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('ws_theme')).toBeNull()
  })

  it('follows a theme chosen in another tab', () => {
    renderWithProviders(<ThemeToggle />)
    localStorage.setItem('ws_theme', 'dark')
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'ws_theme', newValue: 'dark' }))
    })
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  })
})

describe('strap preview helpers', () => {
  it('picks a texture from the material, with the product name for canvas', () => {
    expect(textureFor('Full-Grain Leather', 'Heritage')).toBe('leather')
    expect(textureFor('Suede', 'Vintage Suede')).toBe('suede')
    expect(textureFor('FKM Rubber', 'Diver')).toBe('rubber')
    expect(textureFor('Nylon', 'NATO Stripe Nylon')).toBe('nylon')
    expect(textureFor('Nylon', 'Field Canvas')).toBe('canvas')
    expect(textureFor('Sailcloth', 'Regatta Sailcloth')).toBe('sailcloth')
  })

  it('shades colours and reads how dark they are', () => {
    expect(shade('#808080', 1)).toBe('#ffffff')
    expect(shade('#808080', -1)).toBe('#000000')
    expect(shade('#C68E57', 0)).toBe('#c68e57')
    expect(isDark('#1C1C1C')).toBe(true)
    expect(isDark('#D8C8A8')).toBe(false)
  })

  it('draws Apple Watch bands on a square case and uses the lug width', () => {
    expect(caseShapeFor({ categoryIds: [{ slug: 'apple-watch-straps' }] })).toBe('square')
    expect(caseShapeFor({ categoryIds: [{ slug: 'leather' }] })).toBe('round')
    expect(strapWidthMm({ lugWidthId: { value: 18 } })).toBe(18)
    expect(strapWidthMm({ optionLabel: 'Small' })).toBe(20)
  })
})

const variant = (id, color, hexCode, width) => ({
  _id: id,
  price: 249900,
  stock: 5,
  images: [],
  colorId: { _id: color, name: color, hexCode },
  materialId: { name: 'Full-Grain Leather' },
  lugWidthId: { value: width, label: `${width}mm` },
})

describe('strap on a watch', () => {
  it('describes the strap and the chosen watch', async () => {
    const user = userEvent.setup()
    renderWithProviders(<StrapPreview product={{ name: 'Heritage', categoryIds: [] }} variant={variant('v1', 'Tan', '#C68E57', 20)} />)

    const drawing = screen.getByRole('img', { name: 'Tan Full-Grain Leather strap, 20mm, on a steel watch with a black dial' })
    expect(drawing).toHaveAttribute('data-texture', 'leather')
    expect(drawing).toHaveAttribute('data-strap-width', '20')

    await user.click(screen.getByRole('button', { name: 'Case: Gold' }))
    await user.click(screen.getByRole('button', { name: 'Dial: Blue' }))
    expect(screen.getByRole('img', { name: /on a gold watch with a blue dial/ })).toBeInTheDocument()
  })

  it('opens from the product gallery and stays open when the colour changes', async () => {
    const user = userEvent.setup()
    productApi.bySlug.mockReturnValue(
      envelope({
        _id: 'p1',
        slug: 'heritage',
        name: 'Heritage Leather',
        description: 'Leather',
        images: ['https://example.com/h.jpg'],
        categoryIds: [],
        variants: [variant('v1', 'Tan', '#C68E57', 20), variant('v2', 'Black', '#1C1C1C', 20)],
      })
    )
    productApi.list.mockReturnValue(envelope([], { total: 0 }))
    productApi.variantFits.mockReturnValue(envelope({ lugWidth: null, watches: [] }))
    promotionApi.live.mockReturnValue(envelope([]))
    bundleApi.list.mockReturnValue(envelope([]))
    reviewApi.forProduct.mockReturnValue(envelope({ reviews: [], summary: { average: 0, count: 0, breakdown: {} } }, { total: 0 }))
    renderWithProviders(<ProductPage />, { url: '/products/heritage', path: '/products/:slug' })

    await user.click(await screen.findByRole('button', { name: 'See this strap on a watch' }))
    expect(screen.getByRole('img', { name: /^Tan Full-Grain Leather strap, 20mm/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Black' }))
    const gallery = screen.getByRole('img', { name: /^Black Full-Grain Leather strap, 20mm/ })
    expect(gallery).toBeInTheDocument()
    expect(within(gallery.closest('div.aspect-square')).queryByRole('img', { name: 'Heritage Leather' })).not.toBeInTheDocument()
  })
})

describe('strap gallery', () => {
  it('selects the colour of a photo picked in the gallery', async () => {
    const user = userEvent.setup()
    productApi.bySlug.mockReturnValue(
      envelope({
        _id: 'p1',
        slug: 'heritage',
        name: 'Heritage Leather',
        description: 'Leather',
        images: ['https://example.com/tan.jpg', 'https://example.com/black.jpg'],
        categoryIds: [],
        variants: [
          { ...variant('v1', 'Tan', '#C68E57', 20), images: ['https://example.com/tan.jpg'] },
          { ...variant('v2', 'Black', '#1C1C1C', 20), images: ['https://example.com/black.jpg'] },
        ],
      })
    )
    productApi.list.mockReturnValue(envelope([], { total: 0 }))
    productApi.variantFits.mockReturnValue(envelope({ lugWidth: null, watches: [] }))
    promotionApi.live.mockReturnValue(envelope([]))
    bundleApi.list.mockReturnValue(envelope([]))
    reviewApi.forProduct.mockReturnValue(envelope({ reviews: [], summary: { average: 0, count: 0, breakdown: {} } }, { total: 0 }))
    renderWithProviders(<ProductPage />, { url: '/products/heritage', path: '/products/:slug' })

    await user.click(await screen.findByRole('button', { name: 'Show the Black strap' }))
    expect(screen.getByTestId('location')).toHaveTextContent('variant=v2')
    expect(screen.getByRole('button', { name: 'Black' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('img', { name: 'Heritage Leather' })).toHaveAttribute('src', 'https://example.com/black.jpg')
  })
})

describe('a watch opened at a strap address (M11)', () => {
  it('goes to its Watch Reborn page', async () => {
    productApi.bySlug.mockReturnValue(envelope({ _id: 'w1', kind: 'watch', name: 'Titan Neo', slug: 'titan-neo', images: [], variants: [] }))
    renderWithProviders(<ProductPage />, { url: '/products/titan-neo', path: '/products/:slug' })
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/reborn/watch/titan-neo'))
  })
})
