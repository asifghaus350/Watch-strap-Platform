import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminActivityApi, authApi, settingsApi } from '../api/endpoints'
import { DEFAULT_SETTINGS } from '../config/site'
import AdminRoute from '../routes/AdminRoute'
import { envelope, renderWithProviders } from '../test/render'
import ActivityPage from './pages/ActivityPage'
import HomepagePage from './pages/HomepagePage'
import StoreSettingsPage from './pages/StoreSettingsPage'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn(), update: vi.fn() },
  adminActivityApi: { list: vi.fn() },
}))

const ME = { _id: 'admin1', name: 'Store Admin', email: 'admin@watchstrap.local', role: 'admin' }

const renderAdmin = (url) =>
  renderWithProviders(
    <Routes>
      <Route element={<AdminRoute />}>
        <Route path="admin/settings" element={<StoreSettingsPage />} />
        <Route path="admin/homepage" element={<HomepagePage />} />
        <Route path="admin/activity" element={<ActivityPage />} />
      </Route>
    </Routes>,
    { url, path: '*' }
  )

const saved = { ...DEFAULT_SETTINGS, updatedAt: '2026-10-05T10:00:00.000Z' }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: ME }))
  settingsApi.get.mockReturnValue(envelope(saved))
})

describe('StoreSettingsPage', () => {
  it('checks the form and saves amounts in paise', async () => {
    const user = userEvent.setup()
    settingsApi.update.mockImplementation((body) => envelope({ ...saved, ...body, updatedAt: '2026-10-05T11:00:00.000Z' }))
    renderAdmin('/admin/settings')

    const threshold = await screen.findByLabelText('Free delivery from (₹)')
    expect(threshold).toHaveValue('1999')
    expect(screen.getByText('Shows as: Free delivery across India on orders over ₹1,999')).toBeInTheDocument()

    await user.clear(threshold)
    await user.type(threshold, 'lots')
    await user.clear(screen.getByLabelText('Support email'))
    await user.type(screen.getByLabelText('Support email'), 'nope')
    await user.type(screen.getByLabelText('Instagram (optional)'), 'instagram.com/us')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Please fix the highlighted fields.')
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument()
    expect(screen.getByText('Use a full link starting with https://')).toBeInTheDocument()
    expect(settingsApi.update).not.toHaveBeenCalled()

    await user.clear(threshold)
    await user.type(threshold, '2,499')
    expect(screen.getByText('Shows as: Free delivery across India on orders over ₹2,499')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Support email'))
    await user.type(screen.getByLabelText('Support email'), 'help@watchstrap.local')
    await user.clear(screen.getByLabelText('Instagram (optional)'))
    await user.type(screen.getByLabelText('Instagram (optional)'), 'https://instagram.com/watchstrapco')
    await user.clear(screen.getByLabelText('Message 3 (optional)'))
    await user.click(screen.getByRole('switch', { name: 'Show the announcement bar' }))
    await user.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() =>
      expect(settingsApi.update).toHaveBeenCalledWith(
        expect.objectContaining({
          supportEmail: 'help@watchstrap.local',
          freeShippingThreshold: 249900,
          shippingFee: 9900,
          newArrivalDays: 30,
          announcement: { isVisible: false, messages: DEFAULT_SETTINGS.announcement.messages.slice(0, 2) },
          social: { instagram: 'https://instagram.com/watchstrapco', facebook: '', x: '', youtube: '' },
        })
      )
    )
    expect(await screen.findByText('Settings saved. Free delivery from ₹2,499.')).toBeInTheDocument()
  })

  it('shows the server\'s field errors', async () => {
    const user = userEvent.setup()
    settingsApi.update.mockRejectedValue(new ApiError('Validation failed', 400, { supportPhone: 'Enter a valid support phone number' }))
    renderAdmin('/admin/settings')

    await user.click(await screen.findByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Enter a valid support phone number')).toBeInTheDocument()
  })
})

describe('HomepagePage', () => {
  it('reorders, hides and renames sections, then saves the full list', async () => {
    const user = userEvent.setup()
    settingsApi.update.mockImplementation((body) => envelope({ ...saved, ...body, updatedAt: '2026-10-05T11:00:00.000Z' }))
    renderAdmin('/admin/homepage')

    const list = await screen.findByRole('list', { name: 'Homepage sections, top to bottom' })
    expect(within(list).getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'Hero banner',
      'Strap types',
      'Best sellers',
      'Lug widths',
      'New arrivals',
      'Smartwatch brands',
      'Our story',
      'On sale',
      'Customer reviews',
      'Newsletter sign-up',
      'Trust promises',
    ])
    expect(screen.getByRole('button', { name: 'Move Hero banner up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save homepage' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Move On sale up' }))
    const rows = [...list.querySelectorAll(':scope > li')]
    await user.click(within(rows[3]).getByRole('switch', { name: 'Show' }))
    const bestSellers = rows[2]
    await user.selectOptions(within(bestSellers).getByLabelText('Products to show'), '8')
    const heading = within(bestSellers).getByLabelText('Heading')
    await user.clear(heading)
    await user.type(heading, 'Most loved')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save homepage' }))

    await waitFor(() => expect(settingsApi.update).toHaveBeenCalled())
    const sections = settingsApi.update.mock.calls[0][0].homepageSections
    expect(sections.map((section) => section.type)).toEqual([
      'hero',
      'strap_types',
      'best_sellers',
      'lug_widths',
      'new_arrivals',
      'smartwatch_brands',
      'on_sale',
      'craft_story',
      'reviews',
      'newsletter',
      'trust',
    ])
    expect(sections[2]).toEqual({ type: 'best_sellers', title: 'Most loved', eyebrow: 'Customer favourites', isVisible: true, limit: 8 })
    expect(sections[3]).toMatchObject({ type: 'lug_widths', isVisible: false })
    expect(sections[0]).not.toHaveProperty('limit')
    expect(await screen.findByText('Homepage saved')).toBeInTheDocument()
  })

  it('edits the Watch Reborn home on its own tab and saves only its list', async () => {
    const user = userEvent.setup()
    settingsApi.update.mockImplementation((body) => envelope({ ...saved, ...body, updatedAt: '2026-10-05T11:00:00.000Z' }))
    renderAdmin('/admin/homepage')

    await user.click(await screen.findByRole('tab', { name: 'Watches' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/homepage?store=watches')
    expect(screen.getByRole('link', { name: 'View Watch Reborn home' })).toHaveAttribute('href', '/reborn')
    const list = screen.getByRole('list', { name: 'Homepage sections, top to bottom' })
    expect(within(list).getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'Hero banner',
      'New and vintage cards',
      'Brands',
      'Highlights',
      'New arrivals',
      'Best sellers',
      'Vintage picks',
    ])
    const rows = [...list.querySelectorAll(':scope > li')]
    expect(within(rows[2]).getByRole('link', { name: /Watch brands/ })).toHaveAttribute('href', '/admin/reborn/brands')
    expect(within(rows[1]).getByLabelText('Name (read by screen readers)')).toBeInTheDocument()
    expect(within(rows[1]).queryByLabelText('Line under the heading (optional)')).not.toBeInTheDocument()

    const line = within(rows[2]).getByLabelText('Line under the heading (optional)')
    await user.clear(line)
    await user.type(line, 'Every brand we sell.')
    await user.selectOptions(within(rows[6]).getByLabelText('Products to show'), '4')
    await user.click(screen.getByRole('button', { name: 'Move Vintage picks up' }))
    await user.click(screen.getByRole('button', { name: 'Save homepage' }))

    await waitFor(() => expect(settingsApi.update).toHaveBeenCalled())
    const body = settingsApi.update.mock.calls[0][0]
    expect(Object.keys(body)).toEqual(['rebornHomeSections'])
    expect(body.rebornHomeSections.map((section) => section.type)).toEqual([
      'hero',
      'conditions',
      'brands',
      'highlights',
      'new_arrivals',
      'vintage_picks',
      'best_sellers',
    ])
    expect(body.rebornHomeSections[2]).toEqual({ type: 'brands', title: 'Shop by brand', eyebrow: 'Brands', text: 'Every brand we sell.', isVisible: true })
    expect(body.rebornHomeSections[5]).toMatchObject({ type: 'vintage_picks', limit: 4 })
    expect(await screen.findByText('Watch Reborn home saved')).toBeInTheDocument()
  })

  it('needs a heading on every section', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/homepage')

    const list = await screen.findByRole('list', { name: 'Homepage sections, top to bottom' })
    await user.clear(within([...list.querySelectorAll(':scope > li')][1]).getByLabelText('Heading'))
    await user.click(screen.getByRole('button', { name: 'Save homepage' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Every section needs a heading')
    expect(screen.getByText('Enter a heading')).toBeInTheDocument()
    expect(settingsApi.update).not.toHaveBeenCalled()
  })
})

describe('ActivityPage', () => {
  const entry = (overrides) => ({
    _id: overrides.summary,
    createdAt: '2026-10-05T09:30:00.000Z',
    actorName: 'Priya Sharma',
    actorEmail: 'priya@watchstrap.local',
    entityType: 'order',
    entityId: 'o1',
    ...overrides,
  })

  it('lists changes with links to the record and filters by area', async () => {
    const user = userEvent.setup()
    adminActivityApi.list.mockReturnValue(
      envelope(
        [
          entry({ summary: 'Moved order WS-261005-0001 to shipped' }),
          entry({ summary: 'Updated store settings', entityType: 'settings', entityId: 's1', details: { fields: ['shippingFee'] } }),
          entry({ summary: 'Uploaded 2 image(s)', entityType: 'upload', entityId: null }),
        ],
        { page: 1, limit: 20, total: 3, totalPages: 1, entityTypes: ['order', 'settings', 'upload'] }
      )
    )
    renderAdmin('/admin/activity')

    expect(await screen.findByRole('link', { name: 'Moved order WS-261005-0001 to shipped' })).toHaveAttribute('href', '/admin/orders/o1')
    expect(screen.getByText('Changed: shippingFee')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Uploaded 2 image(s)' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Area' }), 'order')
    await waitFor(() => expect(adminActivityApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ entityType: 'order', page: 1 })))
  })

  it('says when there is nothing yet', async () => {
    adminActivityApi.list.mockReturnValue(envelope([], { page: 1, limit: 20, total: 0, totalPages: 0, entityTypes: [] }))
    renderAdmin('/admin/activity')

    expect(await screen.findByText('No activity yet')).toBeInTheDocument()
  })
})
