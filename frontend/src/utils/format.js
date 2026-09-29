const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

/** The API sends money as integer paise: 249900 → "₹2,499". */
export const formatPrice = (paise) => {
  if (paise === null || paise === undefined) return ''
  return rupees.format(paise / 100)
}

/** 12 → "12 reviews", 1 → "1 review" */
export const pluralize = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
