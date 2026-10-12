import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { catalogApi, productApi } from '../../api/endpoints'
import { envelope, renderWithProviders } from '../../test/render'
import { adviseLugWidth, readRulerScale } from '../../utils/lugWidth'
import LugWidthGuidePage from './LugWidthGuidePage'

vi.mock('../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  catalogApi: { lugWidths: vi.fn() },
  productApi: { list: vi.fn() },
}))

const WIDTHS = [16, 18, 20, 22, 24].map((value) => ({ _id: `w${value}`, value, unit: 'mm', label: `${value}mm` }))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  catalogApi.lugWidths.mockReturnValue(envelope(WIDTHS))
  productApi.list.mockImplementation((params) => envelope([], { page: 1, limit: 1, total: params.lugWidth === '20mm' ? 12 : 5, totalPages: 1 }))
})

describe('adviseLugWidth', () => {
  const stock = [16, 18, 20, 22, 24]

  it('reads a measurement close to a whole size as that size', () => {
    expect(adviseLugWidth(20.2, stock)).toMatchObject({ size: 20, certain: true, stocked: true })
    expect(adviseLugWidth(17.8, stock)).toMatchObject({ size: 18, certain: true })
  })

  it('picks the even size between two, and says it is not certain', () => {
    expect(adviseLugWidth(19.5, stock)).toMatchObject({ size: 20, certain: false, between: [19, 20] })
    expect(adviseLugWidth(20.5, stock)).toMatchObject({ size: 20, certain: false, between: [20, 21] })
  })

  it('suggests the nearest sizes in stock for an odd size', () => {
    expect(adviseLugWidth(19, stock)).toMatchObject({ size: 19, stocked: false, smaller: 18, larger: 20 })
    expect(adviseLugWidth(25, stock)).toMatchObject({ size: 25, stocked: false, smaller: 24, larger: null })
  })

  it('refuses numbers that cannot be a lug width', () => {
    expect(adviseLugWidth(4, stock)).toBeNull()
    expect(adviseLugWidth(Number.NaN, stock)).toBeNull()
  })
})

describe('LugWidthGuidePage', () => {
  it('shows the gap on the diagram and links to the straps in that size', async () => {
    renderWithProviders(<LugWidthGuidePage />, { url: '/lug-width-guide?size=22' })

    expect(screen.getByRole('img', { name: 'A watch with a 22 mm gap between its lugs' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Shop 22mm straps (5)' })).toHaveAttribute('href', '/shop?lugWidth=22mm')

    fireEvent.change(screen.getByLabelText('Lug width: 22 mm'), { target: { value: '20' } })
    expect(screen.getByRole('img', { name: 'A watch with a 20 mm gap between its lugs' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Shop 20mm straps (12)' })).toBeInTheDocument()
  })

  it('turns a measurement into advice', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LugWidthGuidePage />)
    const input = await screen.findByLabelText('Your measurement (mm)')

    await user.type(input, '19.5')
    expect(screen.getByText('Between 19 and 20 mm: most likely 20 mm.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'A watch with a 20 mm gap between its lugs' })).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '19')
    expect(screen.getByText('Your lug width is 19 mm.')).toBeInTheDocument()
    expect(screen.getByText(/We do not make 19 mm straps yet\. A soft 20 mm leather strap often squeezes in\. A 18 mm strap fits/)).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '45')
    expect(screen.getByText(/That does not look like a lug width/)).toBeInTheDocument()
  })

  it('says nothing about stock while the sizes we sell cannot be loaded', async () => {
    const user = userEvent.setup()
    catalogApi.lugWidths.mockRejectedValue(new Error('Server error'))
    renderWithProviders(<LugWidthGuidePage />)

    await user.type(screen.getByLabelText('Your measurement (mm)'), '19')
    expect(screen.getByText('Your lug width is 19 mm.')).toBeInTheDocument()
    expect(screen.queryByText(/We do not make/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Shop/ })).not.toBeInTheDocument()
  })

  it('sets the screen ruler with a card and remembers it', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LugWidthGuidePage />)

    expect(screen.getByText(/Not set for this screen yet/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Set the ruler with a card' }))
    fireEvent.change(screen.getByLabelText('Box width'), { target: { value: '6' } })
    await user.click(screen.getByRole('button', { name: 'Make the box wider' }))
    expect(screen.getByTestId('card-box')).toHaveStyle({ width: '324.96px' })
    await user.click(screen.getByRole('button', { name: 'The box matches the card' }))

    expect(readRulerScale()).toBe(6.02)
    expect(screen.getByText(/Lay the watch face down/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Forget the setting' }))
    expect(readRulerScale()).toBeNull()
  })
})
