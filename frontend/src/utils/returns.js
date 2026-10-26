/**
 * Return windows by kind (M11 Part 4), counted from delivery: straps and
 * new watches in days, vintage pieces in hours (only if not as described).
 * The numbers come from store settings.
 */
export const RETURN_RULES = {
  strap: { label: 'Straps', terms: 'unused, in their original packing' },
  watch: { label: 'New watches', terms: 'unused, with tags, box and warranty card' },
  vintage: { label: 'Vintage pieces', terms: 'only if the piece is not as described' },
}

/** Why a customer sends something back (customer item 6); same keys as the API. */
export const RETURN_REASONS = [
  { value: 'damaged', label: 'Arrived damaged' },
  { value: 'wrong_item', label: 'Wrong item sent' },
  { value: 'not_as_described', label: 'Not as described' },
  { value: 'does_not_fit', label: 'Does not fit my watch' },
  { value: 'changed_mind', label: 'Changed my mind' },
  { value: 'other', label: 'Other' },
]

// A vintage piece comes back only when it is not what was promised.
export const VINTAGE_REASONS = ['damaged', 'wrong_item', 'not_as_described']

export const reasonLabel = (value) => RETURN_REASONS.find((reason) => reason.value === value)?.label ?? value

/** A return request's state, for customers and staff. */
export const RETURN_STATUS = {
  requested: { label: 'Waiting for our team', staffLabel: 'To decide', tone: 'info' },
  approved: { label: 'Approved: send it back', staffLabel: 'Approved, on its way back', tone: 'info' },
  rejected: { label: 'Not accepted', staffLabel: 'Rejected', tone: 'sale' },
  cancelled: { label: 'Withdrawn', staffLabel: 'Withdrawn', tone: 'muted' },
  completed: { label: 'Complete', staffLabel: 'Completed', tone: 'new' },
}

const policyOf = (item) => (item.kind === 'watch' ? (item.condition === 'vintage' ? 'vintage' : 'watch') : 'strap')

/** When the order was delivered (from its status history), or null. */
export const deliveredAt = (order) => {
  const event = [...(order.statusHistory || [])].reverse().find((entry) => entry.status === 'delivered')
  return event ? new Date(event.at) : null
}

/**
 * One window per kind in the order: { key, label, terms, until, open, length }.
 * Empty until the order is delivered; a window of 0 means no returns.
 */
export function returnWindows(order, settings, now = new Date()) {
  const delivered = deliveredAt(order)
  if (!delivered || order.orderStatus !== 'delivered') return []
  const kinds = [...new Set(order.items.filter((item) => !item.isGift).map(policyOf))]
  return kinds.map((key) => {
    const hours = key === 'vintage' ? settings.returnHoursVintage : (key === 'watch' ? settings.returnDaysWatch : settings.returnDaysStrap) * 24
    const until = new Date(delivered.getTime() + hours * 60 * 60 * 1000)
    return {
      key,
      ...RETURN_RULES[key],
      length: key === 'vintage' ? `${hours} hours` : `${hours / 24} days`,
      until: hours > 0 ? until : null,
      open: hours > 0 && until > now,
    }
  })
}
