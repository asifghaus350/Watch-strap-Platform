import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { adminReviewApi, authApi, orderApi, reviewApi } from '../../api/endpoints'
import ReviewsPage from '../../admin/pages/ReviewsPage'
import ProductReviews from '../../components/product/ProductReviews'
import AdminRoute from '../../routes/AdminRoute'
import { envelope, renderWithProviders } from '../../test/render'
import MyReviewsPage from './account/MyReviewsPage'
import OrderDetailPage from './account/OrderDetailPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  orderApi: { get: vi.fn(), cancel: vi.fn() },
  reviewApi: { forProduct: vi.fn(), mine: vi.fn(), create: vi.fn(), update: vi.fn(), uploadPhotos: vi.fn() },
  adminReviewApi: { list: vi.fn(), setStatus: vi.fn() },
}))

const signIn = (role = 'customer') => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { name: 'Asha Rao', email: 'asha@example.com', role } }))
}

const meta = (total, page = 1, limit = 5) => ({ page, limit, total, totalPages: Math.ceil(total / limit) })

beforeEach(() => vi.clearAllMocks())

describe('ProductReviews', () => {
  const summary = { average: 4.3, count: 7, distribution: { 5: 4, 4: 1, 3: 1, 2: 1, 1: 0 } }
  const review = (overrides) => ({
    _id: overrides.title,
    rating: 5,
    content: 'Soft from day one and the stitching is neat.',
    images: [],
    variantName: 'Tan · 20mm',
    createdAt: '2026-09-20T08:00:00.000Z',
    author: 'Asha R.',
    verified: true,
    ...overrides,
  })

  it('shows the summary, the stars breakdown and verified reviews', async () => {
    reviewApi.forProduct.mockReturnValue(
      envelope({ summary, items: [review({ title: 'Lovely', images: ['http://localhost:5000/uploads/a.webp'] }), review({ title: 'Stiff at first', rating: 3, author: 'Rahul M.' })] }, meta(7))
    )
    renderWithProviders(<ProductReviews productId="p1" />)

    expect(await screen.findByText('4.3')).toBeInTheDocument()
    expect(screen.getByText('Based on 7 verified reviews')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '5 stars: 4 reviews' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 stars: 0 reviews' })).toBeDisabled()
    expect(screen.getAllByText('Verified buyer')).toHaveLength(2)
    expect(screen.getByRole('img', { name: 'Photo 1 from Asha R.' })).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
  })

  it('filters by stars from the breakdown and changes the order', async () => {
    const user = userEvent.setup()
    reviewApi.forProduct.mockReturnValue(envelope({ summary, items: [review({ title: 'Lovely' })] }, meta(4)))
    renderWithProviders(<ProductReviews productId="p1" />)

    await user.click(await screen.findByRole('button', { name: '5 stars: 4 reviews' }))
    await waitFor(() => expect(reviewApi.forProduct).toHaveBeenLastCalledWith('p1', expect.objectContaining({ rating: 5, page: 1 })))
    expect(await screen.findByText(/Showing 4 5-star reviews/)).toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'lowest')
    await waitFor(() => expect(reviewApi.forProduct).toHaveBeenLastCalledWith('p1', expect.objectContaining({ sort: 'lowest', rating: 5 })))

    await user.click(screen.getByRole('button', { name: 'Show all' }))
    await waitFor(() => expect(reviewApi.forProduct).toHaveBeenLastCalledWith('p1', expect.objectContaining({ rating: null })))
  })

  it('explains how to review when there are none yet', async () => {
    reviewApi.forProduct.mockReturnValue(envelope({ summary: { average: 0, count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } }, items: [] }, meta(0)))
    renderWithProviders(<ProductReviews productId="p1" />)

    expect(await screen.findByText(/No reviews yet/)).toBeInTheDocument()
  })
})

const order = (overrides = {}) => ({
  _id: 'o1',
  orderNumber: 'WS-260920-0001',
  createdAt: '2026-09-20T08:00:00.000Z',
  orderStatus: 'delivered',
  paymentStatus: 'paid',
  paymentMethod: 'cod',
  subtotal: 249900,
  discount: 0,
  shippingFee: 0,
  total: 249900,
  items: [
    { variantId: 'v1', productName: 'Heritage Leather', productSlug: 'heritage', variantName: 'Tan · 20mm', sku: 'HFL-20-TAN', image: null, quantity: 1, lineTotal: 249900 },
    { variantId: 'v2', productName: 'Diver Rubber', productSlug: 'diver', variantName: 'Black · 22mm', sku: 'DFR-22-BLK', image: null, quantity: 1, lineTotal: 199900 },
  ],
  shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
  statusHistory: [{ status: 'pending', at: '2026-09-20T08:00:00.000Z' }, { status: 'delivered', at: '2026-09-23T08:00:00.000Z' }],
  payment: { status: 'paid' },
  actions: { canCancel: false, canPay: false, nextStatuses: [] },
  ...overrides,
})

describe('reviewing from a delivered order', () => {
  beforeEach(() => signIn())

  const renderOrder = () => renderWithProviders(<OrderDetailPage />, { url: '/account/orders/o1', path: '/account/orders/:id' })

  it('offers a review for unreviewed items and shows the state of reviewed ones', async () => {
    orderApi.get.mockReturnValue(envelope(order()))
    reviewApi.mine.mockReturnValue(
      envelope([{ _id: 'r2', orderId: 'o1', variantId: 'v2', rating: 2, status: 'rejected', moderationNote: 'Not about the strap', content: 'xxxxxxxxxxxx' }])
    )
    renderOrder()

    expect(await screen.findByRole('button', { name: 'Write a review' })).toBeInTheDocument()
    expect(await screen.findByText('Not published')).toBeInTheDocument()
    expect(screen.getByText('Reason: Not about the strap')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit review' })).toBeInTheDocument()
  })

  it('does not offer reviews before delivery', async () => {
    orderApi.get.mockReturnValue(envelope(order({ orderStatus: 'shipped' })))
    reviewApi.mine.mockReturnValue(envelope([]))
    renderOrder()

    expect(await screen.findByRole('heading', { name: 'Order WS-260920-0001' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Write a review' })).not.toBeInTheDocument()
  })

  it('checks the form, uploads photos and submits the review', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(order()))
    reviewApi.mine.mockReturnValue(envelope([{ _id: 'r2', orderId: 'o1', variantId: 'v2', rating: 5, status: 'approved', content: 'Great strap here' }]))
    reviewApi.uploadPhotos.mockReturnValue(envelope([{ url: 'http://localhost:5000/uploads/p1.webp' }]))
    reviewApi.create.mockResolvedValue({ message: 'Thanks! Your review will appear once it is approved.', data: { _id: 'r1' } })
    renderOrder()

    await user.click(await screen.findByRole('button', { name: 'Write a review' }))
    const dialog = screen.getByRole('dialog', { name: 'Review your strap' })
    expect(dialog).toHaveTextContent('Heritage Leather')

    await user.type(within(dialog).getByLabelText('Your review'), 'Too short')
    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }))
    expect(within(dialog).getByText('Choose a rating from 1 to 5 stars')).toBeInTheDocument()
    expect(within(dialog).getByText('Write at least 10 characters')).toBeInTheDocument()
    expect(reviewApi.create).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: '4 stars: Very good' }))
    await user.type(within(dialog).getByLabelText('Headline (optional)'), 'Soft and neat')
    await user.clear(within(dialog).getByLabelText('Your review'))
    await user.type(within(dialog).getByLabelText('Your review'), 'Soft leather and neat stitching. Fits my Seiko.')

    const photo = new File(['img'], 'wrist.webp', { type: 'image/webp' })
    fireEvent.change(within(dialog).getByLabelText('Choose review photos'), { target: { files: [photo] } })
    expect(await within(dialog).findByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', 'http://localhost:5000/uploads/p1.webp')

    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }))

    await waitFor(() =>
      expect(reviewApi.create).toHaveBeenCalledWith({
        orderId: 'o1',
        variantId: 'v1',
        rating: 4,
        title: 'Soft and neat',
        content: 'Soft leather and neat stitching. Fits my Seiko.',
        images: ['http://localhost:5000/uploads/p1.webp'],
      })
    )
    expect(await screen.findByText('Thanks! Your review will appear once it is approved.')).toBeInTheDocument()
  })

  it('shows a refusal from the server inside the form', async () => {
    const user = userEvent.setup()
    orderApi.get.mockReturnValue(envelope(order()))
    reviewApi.mine.mockReturnValue(envelope([]))
    reviewApi.create.mockRejectedValue(new ApiError('You have already reviewed this strap from this order', 409))
    renderOrder()

    await user.click((await screen.findAllByRole('button', { name: 'Write a review' }))[0])
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: '5 stars: Excellent' }))
    await user.type(within(dialog).getByLabelText('Your review'), 'Excellent strap, great value.')
    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already reviewed')
  })
})

describe('MyReviewsPage', () => {
  it('lists my reviews with their status and lets me edit one', async () => {
    const user = userEvent.setup()
    signIn()
    reviewApi.mine.mockReturnValue(
      envelope([
        { _id: 'r1', orderId: 'o1', variantId: 'v1', rating: 4, title: 'Good', content: 'Softened after a week.', status: 'pending', variantName: 'Tan · 20mm', createdAt: '2026-09-25T08:00:00.000Z', productId: { name: 'Heritage Leather', slug: 'heritage', images: [] } },
        { _id: 'r2', orderId: 'o2', variantId: 'v2', rating: 5, content: 'Brilliant strap.', status: 'approved', createdAt: '2026-09-20T08:00:00.000Z', productId: { name: 'Diver Rubber', slug: 'diver', images: [] } },
      ])
    )
    reviewApi.update.mockResolvedValue({ message: 'Review updated. It will appear again once it is approved.', data: {} })
    renderWithProviders(<MyReviewsPage />, { url: '/account/reviews', path: '/account/reviews' })

    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.getByText('Published')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Heritage Leather' })).toHaveAttribute('href', '/products/heritage#reviews')

    await user.click(screen.getByRole('button', { name: 'Edit review of Heritage Leather' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit your review' })
    expect(within(dialog).getByRole('radio', { name: '4 stars: Very good' })).toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: '5 stars: Excellent' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save review' }))

    await waitFor(() => expect(reviewApi.update).toHaveBeenCalledWith('r1', expect.objectContaining({ rating: 5, content: 'Softened after a week.' })))
  })
})

describe('admin ReviewsPage', () => {
  const pendingReview = {
    _id: 'r9',
    status: 'pending',
    rating: 1,
    title: 'Visit my shop',
    content: 'Cheaper straps on my website!',
    images: [],
    variantName: 'Tan · 20mm',
    createdAt: '2026-09-28T08:00:00.000Z',
    productId: { _id: 'p1', name: 'Heritage Leather' },
    userId: { name: 'Rahul Mehta', email: 'rahul@example.com' },
    orderId: { _id: 'o9', orderNumber: 'WS-260920-0009' },
  }

  const renderAdmin = (url = '/admin/reviews') =>
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/reviews" element={<ReviewsPage />} />
        </Route>
      </Routes>,
      { url, path: '*' }
    )

  beforeEach(() => {
    signIn('admin')
    adminReviewApi.list.mockReturnValue(envelope([pendingReview], { ...meta(1, 1, 20), pending: 1 }))
  })

  it('opens on the waiting reviews with their count and links to the order', async () => {
    renderAdmin()

    expect(await screen.findByText('Cheaper straps on my website!')).toBeInTheDocument()
    expect(adminReviewApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }))
    expect(screen.getByRole('tab', { name: /^Waiting\s*1$/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: 'WS-260920-0009' })).toHaveAttribute('href', '/admin/orders/o9')
  })

  it('rejects with a reason the customer will see', async () => {
    const user = userEvent.setup()
    adminReviewApi.setStatus.mockReturnValue(envelope({}))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = screen.getByRole('dialog', { name: 'Reject this review?' })
    await user.type(within(dialog).getByLabelText('Reason for the customer'), 'Advertising another shop')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))

    await waitFor(() => expect(adminReviewApi.setStatus).toHaveBeenCalledWith('r9', 'rejected', 'Advertising another shop'))
    expect(await screen.findByText('Review rejected')).toBeInTheDocument()
  })

  it('publishes a review', async () => {
    const user = userEvent.setup()
    adminReviewApi.setStatus.mockReturnValue(envelope({}))
    renderAdmin()

    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Publish this review?' })).getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(adminReviewApi.setStatus).toHaveBeenCalledWith('r9', 'approved', undefined))
    expect(await screen.findByText('Review published')).toBeInTheDocument()
  })
})
