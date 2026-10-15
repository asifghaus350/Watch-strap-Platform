import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminContentApi, authApi } from '../api/endpoints'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import { BlogAdminPage, FaqAdminPage, PagesAdminPage } from './pages/ContentAdminPages'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  uploadApi: { images: vi.fn() },
  adminContentApi: {
    pages: vi.fn(),
    page: vi.fn(),
    createPage: vi.fn(),
    updatePage: vi.fn(),
    setPageStatus: vi.fn(),
    posts: vi.fn(),
    post: vi.fn(),
    createPost: vi.fn(),
    updatePost: vi.fn(),
    setPostStatus: vi.fn(),
    faqs: vi.fn(),
    createFaq: vi.fn(),
    updateFaq: vi.fn(),
    setFaqStatus: vi.fn(),
  },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/pages" element={<PagesAdminPage />} />
        <Route path="admin/blog" element={<BlogAdminPage />} />
        <Route path="admin/faq" element={<FaqAdminPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
})

describe('PagesAdminPage', () => {
  beforeEach(() => {
    adminContentApi.pages.mockReturnValue(
      envelope([
        { _id: 'pg1', title: 'About us', slug: 'about', placement: 'help', status: 'published', updatedAt: '2026-10-01T10:00:00Z' },
        { _id: 'pg2', title: 'Terms', slug: 'terms', placement: 'policy', status: 'draft', updatedAt: '2026-10-02T10:00:00Z' },
      ])
    )
  })

  it('writes a new page with a slug from the title and a live preview', async () => {
    const user = userEvent.setup()
    adminContentApi.createPage.mockImplementation((body) => envelope({ _id: 'new', ...body }))
    renderAdmin('/admin/pages')

    await user.click(await screen.findByRole('button', { name: 'New page' }))
    const dialog = screen.getByRole('dialog', { name: 'New page' })
    await user.click(within(dialog).getByRole('button', { name: 'Create page' }))
    expect(within(dialog).getByText('Write the page text')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Title'), 'Shipping & Delivery')
    expect(within(dialog).getByLabelText('Address')).toHaveValue('shipping-delivery')
    await user.type(within(dialog).getByLabelText('Page text'), '## Charges{enter}{enter}Free over {{freeShipping}.')
    await user.click(within(dialog).getByRole('tab', { name: 'preview' }))
    expect(within(dialog).getByRole('heading', { name: 'Charges' })).toBeInTheDocument()
    expect(within(dialog).getByText('Free over ₹1,999.')).toBeInTheDocument()

    await user.selectOptions(within(dialog).getByLabelText('Linked from'), 'policy')
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'published')
    await user.click(within(dialog).getByRole('button', { name: 'Create page' }))

    await waitFor(() =>
      expect(adminContentApi.createPage).toHaveBeenCalledWith({
        title: 'Shipping & Delivery',
        slug: 'shipping-delivery',
        summary: '',
        seoDescription: '',
        shareImage: null,
        body: '## Charges\n\nFree over {freeShipping}.',
        placement: 'policy',
        sortOrder: 0,
        status: 'published',
      })
    )
    expect(await screen.findByText('Shipping & Delivery saved')).toBeInTheDocument()
  })

  it('publishes and unpublishes from the list, and shows a taken address', async () => {
    const user = userEvent.setup()
    adminContentApi.setPageStatus.mockReturnValue(envelope({}))
    adminContentApi.page.mockReturnValue(envelope({ _id: 'pg2', title: 'Terms', slug: 'terms', summary: '', body: 'Rules.', placement: 'policy', sortOrder: 0, status: 'draft' }))
    adminContentApi.updatePage.mockRejectedValue(new ApiError('A record with the same slug already exists', 409))
    renderAdmin('/admin/pages')

    await user.click(await screen.findByRole('button', { name: 'Unpublish About us' }))
    await waitFor(() => expect(adminContentApi.setPageStatus).toHaveBeenCalledWith('pg1', 'draft'))
    await user.click(screen.getByRole('button', { name: 'Publish Terms' }))
    await waitFor(() => expect(adminContentApi.setPageStatus).toHaveBeenCalledWith('pg2', 'published'))
    expect(screen.getByRole('link', { name: 'View About us' })).toHaveAttribute('href', '/pages/about')

    await user.click(screen.getByRole('button', { name: /^Terms/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Terms' })
    await user.click(within(dialog).getByRole('button', { name: 'Save page' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('A record with the same slug already exists')
  })
})

describe('BlogAdminPage', () => {
  it('saves tags as a list and leaves out an empty author', async () => {
    const user = userEvent.setup()
    adminContentApi.posts.mockReturnValue(envelope([], { page: 1, limit: 20, total: 0, totalPages: 0 }))
    adminContentApi.createPost.mockImplementation((body) => envelope({ _id: 'b1', ...body }))
    renderAdmin('/admin/blog')

    await user.click(await screen.findByRole('button', { name: 'New post' }))
    const dialog = screen.getByRole('dialog', { name: 'New post' })
    await user.type(within(dialog).getByLabelText('Title'), 'Leather care')
    await user.type(within(dialog).getByLabelText('Post'), 'Wipe it dry.')
    await user.type(within(dialog).getByLabelText('Tags (optional)'), 'care, leather!, x')
    await user.click(within(dialog).getByRole('button', { name: 'Create post' }))
    expect(within(dialog).getByText('Tags are words of up to 30 letters or numbers')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Tags (optional)'))
    await user.type(within(dialog).getByLabelText('Tags (optional)'), 'care, Leather ')
    await user.click(within(dialog).getByRole('button', { name: 'Create post' }))

    await waitFor(() =>
      expect(adminContentApi.createPost).toHaveBeenCalledWith({
        title: 'Leather care',
        slug: 'leather-care',
        excerpt: '',
        seoDescription: '',
        body: 'Wipe it dry.',
        coverImage: null,
        tags: ['care', 'Leather'],
        status: 'draft',
      })
    )
  })
})

describe('FaqAdminPage', () => {
  it('lists questions and hides one with its switch', async () => {
    const user = userEvent.setup()
    adminContentApi.faqs.mockReturnValue(
      envelope([{ _id: 'f1', category: 'Payments', question: 'Do you take UPI?', answer: 'Yes.', sortOrder: 0, isActive: true }])
    )
    adminContentApi.setFaqStatus.mockReturnValue(envelope({}))
    renderAdmin('/admin/faq')

    expect(await screen.findByText('Do you take UPI?')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Show “Do you take UPI?”' }))

    await waitFor(() => expect(adminContentApi.setFaqStatus).toHaveBeenCalledWith('f1', false))
    expect(await screen.findByText('Question hidden')).toBeInTheDocument()
  })
})
