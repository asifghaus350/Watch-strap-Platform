import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adminCatalogApi, adminContentApi, authApi } from '../../api/endpoints'
import { PagesAdminPage } from '../../admin/pages/ContentAdminPages'
import RichText from '../../components/content/RichText'
import { toDescription, useSeo } from '../../hooks/useSeo'
import AdminRoute from '../../routes/AdminRoute'
import { envelope, renderWithProviders } from '../../test/render'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminCatalogApi: { uploadImages: vi.fn() },
  adminContentApi: { pages: vi.fn(), createPage: vi.fn(), updatePage: vi.fn() },
}))

const meta = (selector) => document.head.querySelector(selector)?.getAttribute('content')

function Page(props) {
  useSeo(props)
  return <p>page</p>
}

beforeEach(() => {
  vi.clearAllMocks()
  document.head.innerHTML = ''
})

describe('search details (useSeo)', () => {
  it('sets the title, description, share image, canonical address and structured data', () => {
    const { unmount } = renderWithProviders(
      <Page title="Heritage Leather" description="Full-grain **leather** in tan, brown and black." image="/uploads/2026/10/x-1600.webp" type="product" jsonLd={{ '@type': 'Product', name: 'Heritage Leather' }} />,
      { url: '/products/heritage?variant=v1' }
    )

    expect(document.title).toBe('Heritage Leather · Watch Strap Co.')
    expect(meta('meta[name="description"]')).toBe('Full-grain leather in tan, brown and black.')
    expect(meta('meta[property="og:image"]')).toBe(`${window.location.origin}/uploads/2026/10/x-1600.webp`)
    expect(meta('meta[property="og:type"]')).toBe('product')
    expect(meta('meta[name="robots"]')).toBe('index, follow')
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', `${window.location.origin}${window.location.pathname}`)
    expect(JSON.parse(document.head.querySelector('script[type="application/ld+json"]').textContent)).toEqual({ '@type': 'Product', name: 'Heritage Leather' })

    unmount()
    expect(document.head.querySelector('script[type="application/ld+json"]')).toBeNull()
  })

  it('falls back to the tagline and the default share image', () => {
    renderWithProviders(<Page />)
    expect(meta('meta[name="description"]')).toBe('Handcrafted straps, matched to your watch.')
    expect(meta('meta[property="og:image"]')).toMatch(/\/og-default\.png$/)
  })

  it('keeps private pages out of search results', () => {
    window.history.pushState({}, '', '/account/orders')
    renderWithProviders(<Page title="My orders" />)
    expect(meta('meta[name="robots"]')).toBe('noindex, nofollow')
    window.history.pushState({}, '', '/')
  })

  it('makes a short plain description', () => {
    expect(toDescription('## Care\n\n![Strap](/uploads/a.webp)\n\nWipe [the strap](/pages/care) dry.')).toBe('Care Wipe the strap dry.')
    expect(toDescription('word '.repeat(60)).length).toBeLessThanOrEqual(161)
  })
})

describe('images in content text', () => {
  it('shows an uploaded or https image on its own line, and drops any other address', () => {
    renderWithProviders(
      <RichText text={'Before.\n\n![Tan strap on a diver](/uploads/2026/10/tan-1600.webp)\n\n![Bad](javascript:alert(1))\n\nAfter.'} />
    )

    const image = screen.getByRole('img', { name: 'Tan strap on a diver' })
    expect(image).toHaveAttribute('src', '/uploads/2026/10/tan-1600.webp')
    expect(screen.getByText('Tan strap on a diver', { selector: 'figcaption' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Bad' })).not.toBeInTheDocument()
    expect(screen.getByText('After.')).toBeInTheDocument()
  })

  it('uploads an image from the page editor and puts it in the text', async () => {
    const user = userEvent.setup()
    localStorage.setItem('ws_token', 'jwt')
    authApi.profile.mockReturnValue(envelope({ user: { _id: 'a1', name: 'Admin', email: 'admin@watchstrap.local', role: 'admin' } }))
    adminContentApi.pages.mockReturnValue(envelope([]))
    adminCatalogApi.uploadImages.mockReturnValue(envelope([{ url: 'http://localhost:5000/uploads/2026/10/fit-1600.webp' }]))
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/pages" element={<PagesAdminPage />} />
        </Route>
      </Routes>,
      { url: '/admin/pages', path: '*' }
    )

    await user.click(await screen.findByRole('button', { name: 'New page' }))
    await user.type(screen.getByLabelText('Page text'), 'How to fit it.')
    await user.upload(screen.getByLabelText('Page text: insert an image'), new File(['x'], 'lug-gap.jpg', { type: 'image/jpeg' }))

    await waitFor(() => expect(screen.getByLabelText('Page text')).toHaveValue('How to fit it.\n\n![lug-gap](http://localhost:5000/uploads/2026/10/fit-1600.webp)'))
    expect(screen.getByLabelText('Search description')).toBeInTheDocument()
  })
})
