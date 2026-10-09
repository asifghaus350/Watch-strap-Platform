/** Support request topics, as the contact form shows them. */
export const SUPPORT_TOPICS = [
  { value: 'order', label: 'An order' },
  { value: 'fit', label: 'Fit and sizing' },
  { value: 'product', label: 'A strap' },
  { value: 'return', label: 'Return or exchange' },
  { value: 'payment', label: 'Payment' },
  { value: 'account', label: 'My account' },
  { value: 'other', label: 'Something else' },
]

export const topicLabel = (value) => SUPPORT_TOPICS.find((topic) => topic.value === value)?.label ?? value

/** Support request statuses: label and Badge tone. */
export const SUPPORT_STATUS = {
  open: { label: 'Open', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'muted' },
  resolved: { label: 'Resolved', tone: 'new' },
}

/** Gallery photo statuses, in the customer's words. */
export const GALLERY_STATUS = {
  pending: { label: 'Waiting for approval', tone: 'info' },
  approved: { label: 'In the gallery', tone: 'new' },
  rejected: { label: 'Not published', tone: 'sale' },
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/** A reason a chosen file cannot be uploaded, or '' when it can. */
export const photoProblem = (file) => {
  if (!PHOTO_TYPES.includes(file.type)) return 'Choose a JPG, PNG or WebP photo'
  if (file.size > MAX_PHOTO_BYTES) return 'The photo must be 5 MB or smaller'
  return ''
}
