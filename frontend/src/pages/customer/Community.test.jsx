import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import {
  adminGalleryApi,
  adminNewsletterApi,
  adminSupportApi,
  authApi,
  galleryApi,
  newsletterApi,
  orderApi,
  settingsApi,
  supportApi,
} from '../../api/endpoints'
import { GalleryAdminPage, SubscribersPage, SupportRequestAdminPage } from '../../admin/pages/CommunityAdminPages'
import { DEFAULT_SETTINGS } from '../../config/site'
import AdminRoute from '../../routes/AdminRoute'
import ProtectedRoute from '../../routes/ProtectedRoute'
import { envelope, renderWithProviders } from '../../test/render'
import { GuestRequestPage, MyRequestPage } from './account/SupportPages'
import { ContactPage, GalleryPage, UnsubscribePage } from './CommunityPages'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
  orderApi: { list: vi.fn() },
  galleryApi: { list: vi.fn(), mine: vi.fn(), myStraps: vi.fn(), upload: vi.fn(), submit: vi.fn(), remove: vi.fn() },
  supportApi: { create: vi.fn(), mine: vi.fn(), get: vi.fn(), reply: vi.fn(), byKey: vi.fn(), replyByKey: vi.fn() },
  newsletterApi: { subscribe: vi.fn(), unsubscribe: vi.fn() },
  adminGalleryApi: { list: vi.fn(), setStatus: vi.fn() },
  adminSupportApi: { list: vi.fn(), get: vi.fn(), reply: vi.fn(), setStatus: vi.fn() },
  adminNewsletterApi: {
    list: vi.fn(),
    setStatus: vi.fn(),
    campaigns: vi.fn(() => Promise.resolve({ success: true, data: [], meta: { subscribers: 0 } })),
    createCampaign: vi.fn(),
    updateCampaign: vi.fn(),
    testCampaign: vi.fn(),
    sendCampaign: vi.fn(),
  },
}))

const ASHA = { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer' }
const ADMIN = { _id: 'a1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const signIn = (user) => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user }))
}

const page = (total) => ({ page: 1, limit: 12, total, totalPages: total ? 1 : 0 })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  settingsApi.get.mockReturnValue(envelope(DEFAULT_SETTINGS))
  orderApi.list.mockReturnValue(envelope([{ _id: 'o1', orderNumber: 'WS-261001-0001' }], page(1)))
  galleryApi.list.mockReturnValue(envelope([], page(0)))
  galleryApi.mine.mockReturnValue(envelope([]))
  galleryApi.myStraps.mockReturnValue(envelope([{ _id: 'p1', name: 'Heritage Leather' }]))
})

describe('customer gallery', () => {
  it('shows approved photos and asks guests to sign in to share', async () => {
    galleryApi.list.mockReturnValue(
      envelope(
        [{ _id: 'g1', image: 'http://x/uploads/a.png', caption: 'Monsoon tested', author: 'Rahul M.', watchName: 'Casio Edifice', product: { name: 'Diver Rubber', slug: 'diver' } }],
        page(1)
      )
    )
    renderWithProviders(<GalleryPage />, { url: '/gallery' })

    expect(await screen.findByText('Monsoon tested')).toBeInTheDocument()
    expect(screen.getByText('Rahul M. · on a Casio Edifice')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Diver Rubber' })).toHaveAttribute('href', '/products/diver')
    expect(screen.getByRole('link', { name: 'Sign in to share your strap' })).toHaveAttribute('href', '/login')
  })

  it('uploads a photo, sends it for approval and lists it under Your photos', async () => {
    const user = userEvent.setup()
    signIn(ASHA)
    galleryApi.upload.mockReturnValue(envelope([{ url: 'http://localhost:5000/uploads/2026/10/me.png' }]))
    galleryApi.submit.mockReturnValue(envelope({ _id: 'g2', status: 'pending' }))
    galleryApi.mine
      .mockReturnValueOnce(envelope([]))
      .mockReturnValue(envelope([{ _id: 'g2', image: 'http://localhost:5000/uploads/2026/10/me.png', status: 'rejected', caption: 'Mine', moderationNote: 'Too blurry' }]))
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview')
    renderWithProviders(<GalleryPage />, { url: '/gallery' })

    await user.click((await screen.findAllByRole('button', { name: 'Share your strap' }))[0])
    const dialog = screen.getByRole('dialog', { name: 'Share your strap' })
    await user.click(within(dialog).getByRole('button', { name: 'Send photo' }))
    expect(within(dialog).getByText('Choose a photo of your strap')).toBeInTheDocument()

    await user.upload(within(dialog).getByLabelText('Choose a photo of your strap'), new File(['x'], 'me.png', { type: 'image/png' }))
    await user.type(within(dialog).getByLabelText('Your watch (optional)'), 'Titan Neo')
    await user.selectOptions(await within(dialog).findByLabelText('Which strap? (optional)'), 'p1')
    await user.click(within(dialog).getByRole('button', { name: 'Send photo' }))

    await waitFor(() =>
      expect(galleryApi.submit).toHaveBeenCalledWith({ image: 'http://localhost:5000/uploads/2026/10/me.png', caption: '', watchName: 'Titan Neo', productId: 'p1' })
    )
    expect(await screen.findByRole('heading', { name: 'Your photos' })).toBeInTheDocument()
    expect(screen.getByText('Reason: Too blurry')).toBeInTheDocument()
  })
})

describe('contact form', () => {
  it('asks a guest for a way to reply, then sends the request', async () => {
    const user = userEvent.setup()
    supportApi.create.mockReturnValue(envelope({ _id: 's1', requestNumber: 'SR-261009-0001' }))
    renderWithProviders(<ContactPage />, { url: '/contact' })

    await user.type(await screen.findByLabelText('Your name'), 'Kavya Menon')
    await user.type(screen.getByLabelText('Subject'), 'Do you make 19mm straps?')
    await user.type(screen.getByLabelText('Message'), 'I have an older watch with 19mm lugs.')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(screen.getByText('Leave an email or a mobile number so we can reply')).toBeInTheDocument()
    expect(supportApi.create).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Email'), 'kavya@example.com')
    await user.selectOptions(screen.getByLabelText('What is it about?'), 'product')
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    expect(await screen.findByText('Thanks! Request SR-261009-0001 has reached our team.')).toBeInTheDocument()
    expect(supportApi.create).toHaveBeenCalledWith({
      name: 'Kavya Menon',
      email: 'kavya@example.com',
      topic: 'product',
      subject: 'Do you make 19mm straps?',
      message: 'I have an older watch with 19mm lugs.',
    })
    expect(orderApi.list).not.toHaveBeenCalled()
  })

  it('lets a signed-in customer pick an order and follow the request', async () => {
    const user = userEvent.setup()
    signIn(ASHA)
    supportApi.create.mockReturnValue(envelope({ _id: 's2', requestNumber: 'SR-261009-0002' }))
    renderWithProviders(<ContactPage />, { url: '/contact' })

    expect(await screen.findByText(/Signed in as Asha Rao/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Your name')).not.toBeInTheDocument()
    await user.selectOptions(await screen.findByLabelText('Order (optional)'), 'o1')
    await user.type(screen.getByLabelText('Subject'), 'Loose pins')
    await user.type(screen.getByLabelText('Message'), 'The pins on my strap are loose.')
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    expect(await screen.findByRole('link', { name: 'See my request' })).toHaveAttribute('href', '/account/support/s2')
    expect(supportApi.create).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'o1', topic: 'order' }))
  })
})

describe('my request', () => {
  it('shows the conversation and sends a reply', async () => {
    const user = userEvent.setup()
    signIn(ASHA)
    const request = {
      _id: 's1',
      requestNumber: 'SR-261009-0001',
      subject: 'Loose pins',
      topic: 'order',
      status: 'resolved',
      order: null,
      messages: [
        { _id: 'm1', from: 'customer', body: 'The pins are loose.', createdAt: '2026-10-08T10:00:00Z' },
        { _id: 'm2', from: 'staff', body: 'New pins are on the way.', createdAt: '2026-10-08T12:00:00Z' },
      ],
    }
    supportApi.get.mockReturnValue(envelope(request))
    supportApi.reply.mockReturnValue(
      envelope({ ...request, status: 'open', messages: [...request.messages, { _id: 'm3', from: 'customer', body: 'They have not arrived yet.', createdAt: '2026-10-09T10:00:00Z' }] })
    )
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="account/support/:id" element={<MyRequestPage />} />
        </Route>
      </Routes>,
      { url: '/account/support/s1' }
    )

    expect(await screen.findByText('New pins are on the way.')).toBeInTheDocument()
    expect(screen.getByText(/Watch Strap Co. team/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Need more help? Writing again reopens this request.'), 'They have not arrived yet.')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))

    expect(await screen.findByText('They have not arrived yet.', { selector: 'p' })).toBeInTheDocument()
    expect(supportApi.reply).toHaveBeenCalledWith('s1', 'They have not arrived yet.')
    expect(screen.getByText('Open')).toBeInTheDocument()
  })
})

describe('newsletter unsubscribe', () => {
  it('unsubscribes with the token from the link', async () => {
    const user = userEvent.setup()
    newsletterApi.unsubscribe.mockReturnValue(envelope({ email: 'reader@example.com', status: 'unsubscribed' }))
    renderWithProviders(<UnsubscribePage />, { url: '/newsletter/unsubscribe?token=abc' })

    await user.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    expect(await screen.findByText('You have been unsubscribed.')).toBeInTheDocument()
    expect(newsletterApi.unsubscribe).toHaveBeenCalledWith('abc')
  })

  it('explains a bad link', async () => {
    const user = userEvent.setup()
    newsletterApi.unsubscribe.mockRejectedValue(new ApiError('This unsubscribe link is not valid', 404))
    renderWithProviders(<UnsubscribePage />, { url: '/newsletter/unsubscribe?token=nope' })

    await user.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This unsubscribe link is not valid')
  })
})

describe('admin community screens', () => {
  const renderAdmin = (url) =>
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="admin/gallery" element={<GalleryAdminPage />} />
          <Route path="admin/support/:id" element={<SupportRequestAdminPage />} />
          <Route path="admin/newsletter" element={<SubscribersPage />} />
        </Route>
      </Routes>,
      { url, path: '*' }
    )

  beforeEach(() => signIn(ADMIN))

  it('approves a waiting gallery photo', async () => {
    const user = userEvent.setup()
    adminGalleryApi.list.mockReturnValue(
      envelope([{ _id: 'g1', image: 'http://x/uploads/a.png', caption: 'Weekend look', status: 'pending', userId: { name: 'Rahul Mehta', email: 'rahul@example.com' }, createdAt: '2026-10-08T10:00:00Z' }], {
        ...page(1),
        pending: 1,
      })
    )
    adminGalleryApi.setStatus.mockReturnValue(envelope({ _id: 'g1', status: 'approved' }))
    renderAdmin('/admin/gallery')

    expect(await screen.findByText('Weekend look')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(adminGalleryApi.setStatus).toHaveBeenCalledWith('g1', 'approved', undefined))
  })

  it('replies to a support request and resolves it', async () => {
    const user = userEvent.setup()
    const request = {
      _id: 's1',
      requestNumber: 'SR-261009-0001',
      subject: 'Do you make 19mm straps?',
      topic: 'product',
      status: 'open',
      name: 'Kavya Menon',
      email: 'kavya@example.com',
      userId: null,
      createdAt: '2026-10-09T10:00:00Z',
      messages: [{ _id: 'm1', from: 'customer', body: 'I have 19mm lugs.', createdAt: '2026-10-09T10:00:00Z' }],
    }
    adminSupportApi.get.mockReturnValue(envelope(request))
    adminSupportApi.reply.mockReturnValue(
      envelope({ ...request, status: 'resolved', messages: [...request.messages, { _id: 'm2', from: 'staff', authorId: { name: 'Store Admin' }, body: 'Not yet, sorry.', createdAt: '2026-10-09T11:00:00Z' }] })
    )
    renderAdmin('/admin/support/s1')

    expect(await screen.findByText('I have 19mm lugs.')).toBeInTheDocument()
    expect(screen.getByText(/A guest cannot sign in to read replies/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Reply'), 'Not yet.')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(screen.getByText('Write at least 10 characters')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Reply'), ' We will add them soon.')
    await user.selectOptions(screen.getByLabelText('Then mark as'), 'resolved')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    await waitFor(() =>
      expect(adminSupportApi.reply).toHaveBeenCalledWith('s1', { message: 'Not yet. We will add them soon.', status: 'resolved' })
    )
    expect(await screen.findByText('Not yet, sorry.')).toBeInTheDocument()
  })

  it('unsubscribes a newsletter subscriber', async () => {
    const user = userEvent.setup()
    adminNewsletterApi.list.mockReturnValue(
      envelope([{ _id: 'n1', email: 'reader@example.com', status: 'subscribed', source: 'footer', subscribedAt: '2026-10-01T10:00:00Z' }], { ...page(1), subscribed: 1 })
    )
    adminNewsletterApi.setStatus.mockReturnValue(envelope({ _id: 'n1', status: 'unsubscribed' }))
    renderAdmin('/admin/newsletter')

    expect(await screen.findByText(/^1 subscribed/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unsubscribe reader@example.com' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Unsubscribe' }))
    await waitFor(() => expect(adminNewsletterApi.setStatus).toHaveBeenCalledWith('n1', 'unsubscribed'))
  })

  it('writes a newsletter, sends a test and then sends it to every subscriber', async () => {
    const user = userEvent.setup()
    adminNewsletterApi.list.mockReturnValue(envelope([], { ...page(1), subscribed: 2 }))
    adminNewsletterApi.campaigns.mockReturnValue(envelope([], { subscribers: 2 }))
    const saved = { _id: 'c1', subject: 'Diwali straps', body: '## New straps\n\nFor every watch.', status: 'draft' }
    adminNewsletterApi.createCampaign.mockReturnValue(envelope(saved))
    adminNewsletterApi.updateCampaign.mockReturnValue(envelope(saved))
    adminNewsletterApi.testCampaign.mockReturnValue(Promise.resolve({ success: true, message: 'Test sent to admin@watchstrap.local', data: {} }))
    adminNewsletterApi.sendCampaign.mockReturnValue(
      Promise.resolve({ success: true, message: 'Sending to 2 subscribers', data: { ...saved, status: 'sending', recipientCount: 2 } })
    )
    renderAdmin('/admin/newsletter')

    await user.click(await screen.findByRole('button', { name: 'New newsletter' }))
    const dialog = screen.getByRole('dialog', { name: 'New newsletter' })
    await user.type(within(dialog).getByLabelText('Subject'), 'Diwali straps')
    await user.type(within(dialog).getByRole('textbox', { name: 'Newsletter' }), '## New straps{enter}{enter}For every watch.')

    await user.click(within(dialog).getByRole('button', { name: 'Send me a test' }))
    expect(await screen.findByText('Test sent to admin@watchstrap.local')).toBeInTheDocument()
    expect(adminNewsletterApi.createCampaign).toHaveBeenCalledWith({ subject: 'Diwali straps', body: '## New straps\n\nFor every watch.' })
    expect(adminNewsletterApi.testCampaign).toHaveBeenCalledWith('c1')

    await user.click(within(dialog).getByRole('button', { name: 'Send to 2 subscribers' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Send to 2 subscribers?' })).getByRole('button', { name: 'Send now' }))
    await waitFor(() => expect(adminNewsletterApi.sendCampaign).toHaveBeenCalledWith('c1'))
    expect(adminNewsletterApi.updateCampaign).toHaveBeenCalledWith('c1', { subject: 'Diwali straps', body: '## New straps\n\nFor every watch.' })
    expect(await screen.findByText('Sending to 2 subscribers')).toBeInTheDocument()
  })
})

describe('a guest follows their support request', () => {
  const request = (messages) => ({
    _id: 'r1',
    requestNumber: 'SR-261016-0003',
    topic: 'fit',
    subject: 'Fit question',
    status: 'in_progress',
    order: null,
    messages,
  })

  it('reads the reply through the private link and answers', async () => {
    const user = userEvent.setup()
    supportApi.byKey.mockReturnValue(
      envelope(
        request([
          { _id: 'm1', from: 'customer', body: 'Does it fit a Seiko 5?', createdAt: '2026-10-16T05:00:00.000Z' },
          { _id: 'm2', from: 'staff', body: 'Yes, Seiko 5 lugs are 20mm.', createdAt: '2026-10-16T06:00:00.000Z' },
        ])
      )
    )
    supportApi.replyByKey.mockReturnValue(
      envelope(request([{ _id: 'm3', from: 'customer', body: 'Thank you, ordering it now!', createdAt: '2026-10-16T07:00:00.000Z' }]))
    )
    renderWithProviders(<GuestRequestPage />, { url: '/support/requests/SR-261016-0003?key=abc123', path: '/support/requests/:number' })

    expect(await screen.findByText('Yes, Seiko 5 lugs are 20mm.')).toBeInTheDocument()
    expect(supportApi.byKey).toHaveBeenCalledWith('SR-261016-0003', 'abc123')
    await user.type(screen.getByLabelText('Write a reply'), 'Thank you, ordering it now!')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))

    expect(supportApi.replyByKey).toHaveBeenCalledWith('SR-261016-0003', 'abc123', 'Thank you, ordering it now!')
    expect(await screen.findByText('Thank you, ordering it now!', { selector: 'p' })).toBeInTheDocument()
  })

  it('explains a link without its key, or with a wrong one', async () => {
    supportApi.byKey.mockRejectedValue(new ApiError('Request not found', 404))
    renderWithProviders(<GuestRequestPage />, { url: '/support/requests/SR-261016-0003?key=wrong', path: '/support/requests/:number' })
    expect(await screen.findByText('This link does not open a request')).toBeInTheDocument()
  })
})
