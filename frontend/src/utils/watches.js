/**
 * Watch Reborn (M11): the specification values of a watch, with labels.
 * Same values as backend/src/constants/watches.js.
 */
const options = (pairs) => pairs.map(([value, label]) => ({ value, label }))

export const WATCH_CONDITIONS = options([
  ['new', 'New'],
  ['vintage', 'Vintage'],
])

export const WATCH_GENDERS = options([
  ['men', 'Men'],
  ['women', 'Women'],
  ['unisex', 'Unisex'],
])

export const WATCH_OCCASIONS = options([
  ['casual', 'Casual'],
  ['formal', 'Formal'],
  ['party', 'Party'],
  ['sports', 'Sports'],
  ['wedding', 'Wedding'],
])

export const WATCH_MOVEMENTS = options([
  ['quartz', 'Quartz'],
  ['automatic', 'Automatic'],
  ['hand-wound', 'Hand-wound'],
  ['solar', 'Solar'],
  ['kinetic', 'Kinetic'],
  ['smart', 'Smart'],
])

export const WATCH_DISPLAY_TYPES = options([
  ['analog', 'Analog'],
  ['digital', 'Digital'],
  ['analog-digital', 'Analog-digital'],
])

export const WATCH_FUNCTIONS = options([
  ['date', 'Date'],
  ['day-date', 'Day and date'],
  ['chronograph', 'Chronograph'],
  ['multifunction', 'Multifunction'],
  ['moon-phase', 'Moon phase'],
  ['gmt', 'GMT / dual time'],
  ['alarm', 'Alarm'],
  ['stopwatch', 'Stopwatch'],
  ['smart', 'Smart features'],
])

export const WATCH_DIAL_SHAPES = options([
  ['round', 'Round'],
  ['square', 'Square'],
  ['rectangle', 'Rectangle'],
  ['tonneau', 'Tonneau'],
  ['oval', 'Oval'],
])

export const WATCH_CASE_MATERIALS = options([
  ['stainless-steel', 'Stainless steel'],
  ['brass', 'Brass'],
  ['titanium', 'Titanium'],
  ['alloy', 'Alloy'],
  ['resin', 'Resin'],
  ['ceramic', 'Ceramic'],
  ['gold-plated', 'Gold plated'],
])

export const WATCH_GLASS = options([
  ['mineral', 'Mineral'],
  ['sapphire', 'Sapphire'],
  ['acrylic', 'Acrylic'],
])

export const WATCH_STRAP_MATERIALS = options([
  ['leather', 'Leather'],
  ['metal', 'Metal'],
  ['silicone', 'Silicone'],
  ['resin', 'Resin'],
  ['nylon', 'Nylon'],
  ['ceramic', 'Ceramic'],
])

export const DIAL_COLOURS = [
  ['black', 'Black', '#1C1C1C'],
  ['white', 'White', '#F4F2EC'],
  ['silver', 'Silver', '#C9CCD1'],
  ['grey', 'Grey', '#7D7D7D'],
  ['blue', 'Blue', '#2F5FA0'],
  ['green', 'Green', '#355E45'],
  ['champagne', 'Champagne', '#D9C49A'],
  ['gold', 'Gold', '#C9A43B'],
  ['rose-gold', 'Rose gold', '#C98E7A'],
  ['brown', 'Brown', '#6B4226'],
  ['red', 'Red', '#9B2C2C'],
  ['mother-of-pearl', 'Mother of pearl', '#EDE6E1'],
].map(([value, label, hex]) => ({ value, label, hex }))

export const VINTAGE_GRADES = [
  ['mint', 'Mint', 'As new: no visible wear, fully original.'],
  ['excellent', 'Excellent', 'Light signs of use seen only up close; runs to specification.'],
  ['very-good', 'Very good', 'Light marks on case or bracelet; dial and hands clean.'],
  ['good', 'Good', 'Visible wear consistent with age; every flaw photographed.'],
  ['fair', 'Fair', 'Clear wear or replaced parts; priced for it, every flaw photographed.'],
].map(([value, label, meaning]) => ({ value, label, meaning }))

export const BOX_AND_PAPERS = options([
  ['none', 'Watch only'],
  ['box', 'Box only'],
  ['papers', 'Papers only'],
  ['both', 'Box and papers'],
])

/** The label of a value in one of the lists above. */
export const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? value ?? ''

export const PROMO_TILE_PLACEMENTS = options([
  ['reborn-home', 'Watch Reborn home'],
  ['reborn-all', 'All watches'],
  ['reborn-new', 'New watches'],
  ['reborn-vintage', 'Vintage'],
])

/** "Men's watch", "Women's watch", "Unisex watch" */
export const genderLabel = (gender) => ({ men: "Men's watch", women: "Women's watch", unisex: 'Unisex watch' })[gender] || 'Watch'

/** "Mon 19 Oct" from "2026-10-19" (the date itself, whatever the viewer's time zone). */
export const shortDay = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')

/** What an offer or coupon is for (M11 Part 4). Old ones without it are for straps. */
export const APPLIES_TO = [
  { value: 'straps', label: 'Straps only' },
  { value: 'watches', label: 'Watches only' },
  { value: 'both', label: 'Straps and watches' },
]
