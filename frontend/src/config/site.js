/**
 * Storefront copy that is part of the design, plus the store settings the
 * page shows until GET /settings answers. The admin changes the real
 * settings in Admin → Store settings; these defaults match the API's.
 */
export const site = {
  trustBlocks: [
    { title: '1 year warranty', text: 'Every strap is covered against defects for a full year.' },
    { title: 'Fast delivery', text: 'Dispatched in 1–2 business days, tracked to your door.' },
    { title: 'Checked fit', text: 'Find My Strap only shows straps made for your watch.' },
  ],
  // Watch Reborn's promises (M11), shown above the footer on watch pages.
  watchTrustBlocks: [
    { title: 'Authorised dealer', text: 'Every new watch carries the official brand warranty and a GST invoice.' },
    { title: 'Honest vintage', text: 'Each piece checked by our watchmaker, graded, every flaw photographed.' },
    { title: 'Straps that fit', text: 'Every watch page shows the straps made for its lug width.' },
  ],
}

const section = (type, title, eyebrow, extra = {}) => ({ type, title, eyebrow, isVisible: true, ...extra })

export const DEFAULT_SETTINGS = {
  storeName: 'Watch Strap Co.',
  tagline: 'Handcrafted straps, matched to your watch.',
  supportEmail: 'support@watchstrap.local',
  supportPhone: '',
  supportHours: 'We reply within 1 business day',
  whatsappNumber: '',
  businessHours: '10 AM to 7 PM, Monday to Saturday',
  announcement: {
    isVisible: true,
    messages: [
      'Free delivery across India on orders over {freeShipping}',
      'Cash on delivery available',
      '1 year warranty on every strap',
    ],
  },
  freeShippingThreshold: 199900,
  shippingFee: 9900,
  newArrivalDays: 30,
  // Selling rules (M11 Part 4), as the API sends them.
  codLimit: 1500000,
  vintageHoldMinutes: 15,
  returnDaysStrap: 7,
  returnDaysWatch: 7,
  returnHoursVintage: 48,
  social: { instagram: '', facebook: '', x: '', youtube: '' },
  homepageSections: [
    section('hero', 'The right strap for the watch you already love.', 'Handcrafted watch straps'),
    section('strap_types', 'Find your material', 'Shop by strap type'),
    section('best_sellers', 'Best sellers', 'Customer favourites', { limit: 4 }),
    section('lug_widths', 'Know your width? Start here.', 'Shop by lug width'),
    section('new_arrivals', 'New arrivals', 'Just in', { limit: 4 }),
    section('smartwatch_brands', 'Made for your smartwatch', 'Smartwatch straps'),
    section('craft_story', 'Straps built around the watch, not the other way round.', ''),
    section('on_sale', 'On sale', 'Limited time', { limit: 4 }),
    section('reviews', 'What customers say', 'Verified reviews'),
    section('newsletter', 'New straps and offers, once a month', 'Newsletter'),
    section('trust', 'Why shop with us', ''),
  ].map((item, order) => ({ ...item, order })),
}
