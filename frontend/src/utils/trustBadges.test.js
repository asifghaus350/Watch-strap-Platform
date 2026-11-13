import { describe, expect, it } from 'vitest'

import { DEFAULT_SETTINGS } from '../config/site'
import { trustBadges } from './trustBadges'

const settings = { ...DEFAULT_SETTINGS, features: { onlinePayment: 'razorpay' } }
const words = (badges) => badges.map((badge) => `${badge.title} ${badge.text}`)

describe('trust badges', () => {
  it('promises a new watch only what its price and the settings allow', () => {
    expect(words(trustBadges(settings, { kind: 'watch', price: 310000, warrantyMonths: 24, authorised: true }))).toEqual([
      '24-Month Brand warranty',
      'Free Delivery',
      '7-Day Easy return',
      'Cash on Delivery',
      'Authorised Dealer',
    ])
    // Above the COD limit: online payment instead, and nothing when that is off too.
    expect(words(trustBadges(settings, { kind: 'watch', price: 1800000, warrantyMonths: 24 }))).toContain('Secure Online payment')
    const offline = trustBadges({ ...settings, features: { onlinePayment: null } }, { kind: 'watch', price: 1800000, warrantyMonths: 24 })
    expect(words(offline).some((text) => /Cash|Online/.test(text))).toBe(false)
    expect(words(offline)).toContain('Genuine Product')
  })

  it('gives a vintage piece its own return window and check, and follows changed settings', () => {
    const changed = { ...settings, returnHoursVintage: 72, codLimit: 0 }
    expect(words(trustBadges(changed, { kind: 'watch', price: 900000, vintage: true, warrantyMonths: 6 }))).toEqual([
      '6-Month Movement warranty',
      'Free Delivery',
      '72-Hour Return if not as described',
      'Secure Online payment',
      'Checked By our watchmaker',
    ])
  })

  it('tells a cheap strap where free delivery starts', () => {
    expect(words(trustBadges(settings, { kind: 'strap', price: 99900 }))).toEqual([
      '1-Year Warranty',
      'Free delivery Above ₹1,999',
      '7-Day Easy return',
      'Cash on Delivery',
      'Checked fit With Find My Strap',
    ])
  })
})
