import { describe, expect, it } from 'vitest'

import { countActiveFilters, readFilters, updateFilters } from './filters'
import { formatPrice, offerTitle, pluralize } from './format'
import { thumbnail } from './images'
import { galleryPhotos, initialVariant, isAvailable, pickVariant, sizeOf, sizeOptions } from './variants'
import { validateLogin, validateRegister } from './validators'

describe('formatPrice', () => {
  it('turns paise into rupees with Indian grouping', () => {
    expect(formatPrice(249900)).toBe('₹2,499')
    expect(formatPrice(12345650)).toBe('₹1,23,456.50')
    expect(formatPrice(0)).toBe('₹0')
    expect(formatPrice(null)).toBe('')
  })

  it('pluralizes', () => {
    expect(pluralize(1, 'review')).toBe('1 review')
    expect(pluralize(3, 'review')).toBe('3 reviews')
  })
})

describe('thumbnail', () => {
  it('uses the stored thumbnail of a processed upload, Cloudinary scaling, and leaves other images alone', () => {
    expect(thumbnail('http://localhost:5000/uploads/2026/10/ab12-1600.webp')).toBe('http://localhost:5000/uploads/2026/10/ab12-480.webp')
    expect(thumbnail('https://res.cloudinary.com/shop/image/upload/v17/watch-strap/x.webp')).toBe(
      'https://res.cloudinary.com/shop/image/upload/c_limit,w_480,q_auto,f_auto/v17/watch-strap/x.webp'
    )
    // Older uploads have no thumbnail; placeholders and other sites are untouched.
    expect(thumbnail('http://localhost:5000/uploads/2026/09/old.jpg')).toBe('http://localhost:5000/uploads/2026/09/old.jpg')
    expect(thumbnail('https://placehold.co/800x800/png')).toBe('https://placehold.co/800x800/png')
    expect(thumbnail(null)).toBeNull()
  })
})

describe('offerTitle', () => {
  it('names a strap set as a set and leaves other offers as they are', () => {
    expect(offerTitle({ type: 'set', title: 'Desk to Weekend' })).toBe('Set: Desk to Weekend')
    expect(offerTitle({ type: 'second_item_discount', title: 'Second strap 20% off' })).toBe('Second strap 20% off')
  })
})

describe('filters in the URL', () => {
  it('reads only known, non-empty keys', () => {
    const params = new URLSearchParams('material=suede&page=2&unknown=x&color=')
    expect(readFilters(params)).toEqual({ material: 'suede', page: '2' })
  })

  it('applies changes, removes cleared keys and resets the page', () => {
    const params = new URLSearchParams('material=suede&page=3')

    expect(updateFilters(params, { color: 'tan' }).toString()).toBe('material=suede&color=tan')
    expect(updateFilters(params, { material: null }).toString()).toBe('')
    expect(updateFilters(params, { page: 4 }).get('page')).toBe('4')
  })

  it('counts filters but not search, sort or page', () => {
    expect(countActiveFilters({ search: 'x', sort: 'newest', page: '2', material: 'suede', onSale: 'true' })).toBe(2)
  })
})

describe('variant selection', () => {
  const tan = { _id: 'tan', name: 'Tan' }
  const black = { _id: 'black', name: 'Black' }
  const variants = [
    { _id: 'v1', colorId: tan, lugWidthId: { label: '20mm' }, stock: 0 },
    { _id: 'v2', colorId: tan, lugWidthId: { label: '22mm' }, stock: 4 },
    { _id: 'v3', colorId: black, lugWidthId: { label: '20mm' }, stock: 2 },
  ]

  it('uses the option label before the lug width as the size', () => {
    expect(sizeOf({ optionLabel: 'Small · 40–42mm', lugWidthId: { label: '20mm' } })).toBe('Small · 40–42mm')
    expect(sizeOptions(variants)).toEqual(['20mm', '22mm'])
  })

  it('starts on the requested variant, else the first in stock', () => {
    expect(initialVariant(variants, 'v3')._id).toBe('v3')
    expect(initialVariant(variants, 'missing')._id).toBe('v2')
  })

  it('keeps the other option when possible and falls back when not', () => {
    expect(pickVariant(variants, { colorId: 'black', size: '20mm' }, 'color')._id).toBe('v3')
    // Black has no 22mm variant: switching colour keeps black, drops 22mm.
    expect(pickVariant(variants, { colorId: 'black', size: '22mm' }, 'color')._id).toBe('v3')
    expect(isAvailable(variants, 'black', '22mm')).toBe(false)
  })
})

describe('gallery photos', () => {
  const tan = { _id: 'tan', name: 'Tan' }
  const black = { _id: 'black', name: 'Black' }
  const variants = [
    { _id: 't41', colorId: tan, optionLabel: '41mm', images: ['t41a', 't41b'] },
    { _id: 't45', colorId: tan, optionLabel: '45mm', images: ['t45a'] },
    { _id: 'b41', colorId: black, optionLabel: '41mm', images: ['b41'] },
    { _id: 'b45', colorId: black, optionLabel: '45mm', images: ['b45'] },
  ]
  const product = { images: [], variants }

  it('shows the chosen size of the chosen colour, then the other colour in that size', () => {
    expect(galleryPhotos(product, variants[0])).toEqual(['t41a', 't41b', 'b41'])
    expect(galleryPhotos(product, variants[1])).toEqual(['t45a', 'b45'])
  })

  it('borrows the colour photos of another size when the size has none, and keeps product photos', () => {
    const bare = { ...variants[1], images: [] }
    expect(galleryPhotos({ images: [], variants: [variants[0], bare, ...variants.slice(2)] }, bare)).toEqual(['t41a', 't41b', 'b45'])
    expect(galleryPhotos({ images: ['main'], variants }, variants[2])).toEqual(['b41', 'main'])
    expect(galleryPhotos(product, null)).toEqual(['t41a', 't41b', 't45a', 'b41', 'b45'])
  })
})

describe('form validation', () => {
  it('checks login fields', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Enter your email',
      password: 'Enter your password',
    })
    expect(validateLogin({ email: 'not-an-email', password: 'x' }).email).toBe('Enter a valid email address')
  })

  it('applies the backend password and name rules on register', () => {
    const errors = validateRegister({ name: 'A', email: 'a@example.com', password: 'short' })
    expect(errors).toEqual({
      name: 'Name must be at least 2 characters',
      password: 'Password must be at least 8 characters',
    })
  })
})

describe('watchLabel', () => {
  it('joins brand, series, model and size without repeating words', async () => {
    const { watchLabel } = await import('./watchLabel')
    expect(watchLabel({ brand: 'Apple', series: 'Apple Watch Series 9', model: 'Series 9', size: '45mm' })).toBe('Apple Watch Series 9 45mm')
    expect(watchLabel({ brand: 'Apple', series: 'Apple Watch SE', model: 'SE (2nd gen)' })).toBe('Apple Watch SE (2nd gen)')
    expect(watchLabel({ brand: 'Samsung', series: 'Galaxy Watch', model: 'Galaxy Watch6 Classic' })).toBe('Samsung Galaxy Watch6 Classic')
    expect(watchLabel({ brand: 'Seiko', series: 'Presage', model: 'Cocktail Time', size: '40.5mm' })).toBe('Seiko Presage Cocktail Time 40.5mm')
    expect(watchLabel({ brand: 'Seiko' })).toBe('Seiko')
  })
})
