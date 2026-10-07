import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { contentApi } from '../../api/endpoints'
import RichText from '../../components/content/RichText'
import { envelope, renderWithProviders } from '../../test/render'
import { BlogListPage, BlogPostPage, CmsPage, FaqPage } from './ContentPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  contentApi: { pages: vi.fn(), page: vi.fn(), posts: vi.fn(), post: vi.fn(), tags: vi.fn(), faqs: vi.fn() },
}))

beforeEach(() => vi.clearAllMocks())

describe('RichText', () => {
  const show = (text) =>
    render(
      <MemoryRouter>
        <RichText text={text} values={{ freeShippingThreshold: 199900, shippingFee: 9900 }} />
      </MemoryRouter>
    )

  it('renders headings, lists, emphasis, links and store placeholders', () => {
    show(
      [
        '## Charges',
        '',
        'Free delivery over {freeShipping}, otherwise {shippingFee}.',
        '',
        '- **Fast** packing',
        '- *Tracked* delivery',
        '',
        '1. Find your width',
        '2. Read the [fitting guide](/pages/strap-fitting-guide) or [the maker](https://example.com/watch)',
      ].join('\n')
    )

    expect(screen.getByRole('heading', { level: 2, name: 'Charges' })).toBeInTheDocument()
    expect(screen.getByText('Free delivery over ₹1,999, otherwise ₹99.')).toBeInTheDocument()
    const [bullets, steps] = screen.getAllByRole('list')
    expect(within(bullets).getByText('Fast').tagName).toBe('STRONG')
    expect(within(bullets).getByText('Tracked').tagName).toBe('EM')
    expect(within(steps).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'fitting guide' })).toHaveAttribute('href', '/pages/strap-fitting-guide')
    expect(screen.getByRole('link', { name: 'the maker' })).toHaveAttribute('rel', 'noreferrer noopener')
  })

  it('never turns text into HTML or unsafe links', () => {
    const { container } = show('<img src=x onerror=alert(1)> and [click](javascript:alert(1)) and [x](//evil.example)')

    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(container.querySelector('script, a')).toBeNull()
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)> and click')
  })
})

describe('content pages', () => {
  it('shows a page with the store values filled in', async () => {
    contentApi.page.mockReturnValue(
      envelope({ title: 'Shipping', summary: 'Where we deliver', body: 'Free over {freeShipping}.', status: 'published', updatedAt: '2026-10-01T10:00:00Z' })
    )
    renderWithProviders(<CmsPage />, { url: '/pages/shipping', path: '/pages/:slug' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Shipping' })).toBeInTheDocument()
    expect(screen.getByText('Free over ₹1,999.')).toBeInTheDocument()
    expect(screen.getByText('Last updated 1 October 2026')).toBeInTheDocument()
    expect(contentApi.page).toHaveBeenCalledWith('shipping')
  })

  it('shows Not found for a missing page and a preview note on a draft', async () => {
    contentApi.page.mockReturnValueOnce(Promise.reject(new ApiError('Page not found', 404)))
    const { unmount } = renderWithProviders(<CmsPage />, { url: '/pages/nope', path: '/pages/:slug' })
    expect(await screen.findByText(/page not found/i)).toBeInTheDocument()
    unmount()

    contentApi.page.mockReturnValue(envelope({ title: 'Draft', body: 'Soon.', status: 'draft', updatedAt: '2026-10-01T10:00:00Z' }))
    renderWithProviders(<CmsPage />, { url: '/pages/draft', path: '/pages/:slug' })
    expect(await screen.findByText('Preview: this page is draft and only staff can see it.')).toBeInTheDocument()
  })

  it('lists posts and filters them by topic', async () => {
    const user = userEvent.setup()
    contentApi.tags.mockReturnValue(envelope([{ tag: 'care', count: 1 }, { tag: 'fitting', count: 2 }]))
    contentApi.posts.mockReturnValue(
      envelope(
        [{ _id: 'b1', slug: 'find-your-lug-width', title: 'Find your lug width', excerpt: 'One number.', tags: ['fitting'], publishedAt: '2026-09-20T10:00:00Z', readingMinutes: 3 }],
        { page: 1, limit: 9, total: 1, totalPages: 1 }
      )
    )
    renderWithProviders(<BlogListPage />, { url: '/blog', path: '/blog' })

    expect(await screen.findByRole('link', { name: /Find your lug width/ })).toHaveAttribute('href', '/blog/find-your-lug-width')
    expect(screen.getByText('20 September 2026 · 3 min read')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /fitting/ }))
    await waitFor(() => expect(contentApi.posts).toHaveBeenLastCalledWith(expect.objectContaining({ tag: 'fitting', page: 1 })))
    expect(screen.getByRole('button', { name: /fitting/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a post with its topics and related posts', async () => {
    contentApi.post.mockReturnValue(
      envelope({
        title: 'Leather care',
        excerpt: 'Make it last.',
        body: '## Daily\n\nWipe it dry.',
        tags: ['care'],
        authorName: 'The Watch Strap Co. team',
        publishedAt: '2026-10-01T10:00:00Z',
        readingMinutes: 2,
        status: 'published',
        related: [{ _id: 'r1', slug: 'materials', title: 'Choosing a material', tags: [], publishedAt: '2026-09-01T10:00:00Z', readingMinutes: 4 }],
      })
    )
    renderWithProviders(<BlogPostPage />, { url: '/blog/leather-care', path: '/blog/:slug' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Leather care' })).toBeInTheDocument()
    expect(screen.getByText('The Watch Strap Co. team · 1 October 2026 · 2 min read')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'care' })).toHaveAttribute('href', '/blog?tag=care')
    expect(screen.getByRole('link', { name: /Choosing a material/ })).toHaveAttribute('href', '/blog/materials')
  })

  it('groups FAQs by category and searches them', async () => {
    const user = userEvent.setup()
    contentApi.faqs.mockReturnValue(
      envelope([
        { _id: 'f1', category: 'Orders & delivery', question: 'Is delivery free?', answer: 'Over {freeShipping}.' },
        { _id: 'f2', category: 'Fit & sizing', question: 'What is lug width?', answer: 'The gap between the lugs.' },
      ])
    )
    renderWithProviders(<FaqPage />, { url: '/faq', path: '/faq' })

    expect(await screen.findByRole('heading', { level: 2, name: 'Orders & delivery' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Fit & sizing' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search questions'), 'lugs')
    expect(screen.queryByText('Is delivery free?')).not.toBeInTheDocument()
    expect(screen.getByText('The gap between the lugs.')).toBeVisible()

    await user.clear(screen.getByLabelText('Search questions'))
    await user.type(screen.getByLabelText('Search questions'), 'warranty')
    expect(screen.getByText('No questions match')).toBeInTheDocument()
  })
})
