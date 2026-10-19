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
