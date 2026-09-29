import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { catalogApi, compatibilityApi, watchApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import FindMyStrapPage from './FindMyStrapPage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn() },
  catalogApi: { lugWidths: vi.fn(), materials: vi.fn(), colors: vi.fn() },
  watchApi: { brands: vi.fn(), series: vi.fn(), models: vi.fn(), sizes: vi.fn() },
  compatibilityApi: { search: vi.fn() },
}))

const brands = [
  { _id: 'b1', name: 'Apple', slug: 'apple', type: 'smart', compatibilityMode: 'explicit' },
  { _id: 'b2', name: 'Seiko', slug: 'seiko', type: 'traditional', compatibilityMode: 'lugWidth' },
]

const card = (slug, name) => ({
  _id: slug,
  slug,
  name,
  image: '',
  fromPrice: 249900,
  inStock: true,
  matchingVariantIds: [`${slug}-v1`],
})

beforeEach(() => {
  vi.clearAllMocks()
  catalogApi.lugWidths.mockReturnValue(envelope([{ _id: 'l20', label: '20mm', value: 20 }]))
  catalogApi.materials.mockReturnValue(envelope([]))
  catalogApi.colors.mockReturnValue(envelope([]))
  watchApi.brands.mockReturnValue(envelope(brands))
  watchApi.series.mockReturnValue(envelope([{ _id: 's1', name: 'Presage', slug: 'presage' }]))
  watchApi.models.mockReturnValue(envelope([{ _id: 'm1', name: 'Cocktail Time', slug: 'cocktail-time' }]))
  watchApi.sizes.mockReturnValue(envelope([{ _id: 'z1', label: '40.5mm' }]))
  compatibilityApi.search.mockReturnValue(
    envelope(
      {
        mode: 'lugWidth',
        resolved: {
          brand: brands[1],
          series: { name: 'Presage' },
          model: { name: 'Cocktail Time' },
          size: { label: '40.5mm' },
          lugWidth: { label: '20mm' },
        },
        items: [card('heritage-leather', 'Heritage Leather'), card('diver-rubber', 'Diver Rubber')],
        suggestions: [],
      },
      { page: 1, limit: 12, total: 2, totalPages: 1 }
    )
  )
})

describe('Find My Strap', () => {
  it('walks brand → series → model → size, keeps it in the URL and shows fitting straps', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FindMyStrapPage />, { url: '/find-my-strap' })

    await user.click(await screen.findByRole('button', { name: 'Seiko' }))
    // A lug-width brand waits for the model before searching.
    expect(compatibilityApi.search).not.toHaveBeenCalled()
    expect(screen.getByText('Choose your model')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Presage' }))
    await user.click(await screen.findByRole('button', { name: 'Cocktail Time' }))
    await user.click(await screen.findByRole('button', { name: '40.5mm' }))

    expect(await screen.findByText('2 straps fit Seiko Cocktail Time 40.5mm')).toBeInTheDocument()
    expect(screen.getByText(/Matched by 20mm lug width/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Heritage Leather' })).toHaveAttribute(
      'href',
      '/products/heritage-leather?variant=heritage-leather-v1'
    )

    expect(screen.getByTestId('location')).toHaveTextContent(
      '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm'
    )
    expect(compatibilityApi.search).toHaveBeenLastCalledWith(
      expect.objectContaining({ brand: 'seiko', series: 'presage', model: 'cocktail-time', size: '40.5mm' })
    )
  })

  it('rebuilds the selection from a shared link', async () => {
    renderWithProviders(<FindMyStrapPage />, {
      url: '/find-my-strap?brand=seiko&series=presage&model=cocktail-time',
    })

    const model = await screen.findByText('· Cocktail Time')
    expect(within(model.closest('section')).getByRole('button', { name: 'Change' })).toBeInTheDocument()
    expect(await screen.findByText(/2 straps fit/)).toBeInTheDocument()
  })

  it('clears deeper levels when an earlier one changes', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FindMyStrapPage />, {
      url: '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm',
    })

    const brandStep = (await screen.findByText('· Seiko')).closest('section')
    await user.click(within(brandStep).getByRole('button', { name: 'Change' }))

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/find-my-strap$/)
  })

  it('shows the API guidance when more detail is needed', async () => {
    compatibilityApi.search.mockRejectedValue(
      new ApiError('Select a watch size or a lug width to find straps', 400)
    )

    renderWithProviders(<FindMyStrapPage />, {
      url: '/find-my-strap?brand=seiko&series=presage&model=cocktail-time',
    })

    expect(await screen.findByText('Almost there')).toBeInTheDocument()
    expect(screen.getByText('Select a watch size or a lug width to find straps')).toBeInTheDocument()
  })

  it('offers nearby widths when nothing fits', async () => {
    const user = userEvent.setup()
    compatibilityApi.search.mockReturnValue(
      envelope(
        {
          mode: 'lugWidth',
          resolved: { lugWidth: { label: '21mm' } },
          items: [],
          suggestions: [{ label: '20mm', value: 20, productCount: 13 }],
        },
        { page: 1, limit: 12, total: 0, totalPages: 0 }
      )
    )

    renderWithProviders(<FindMyStrapPage />, { url: '/find-my-strap?by=width&lugWidth=21mm' })

    await user.click(await screen.findByRole('button', { name: '20mm · 13 straps' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/find-my-strap?by=width&lugWidth=20mm')
  })
})
