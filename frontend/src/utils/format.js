const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const withPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

/**
 * The API sends money as integer paise: 249900 → "₹2,499",
 * 224910 → "₹2,249.10" (never "₹2,249.1").
 */
export const formatPrice = (paise) => {
  if (paise === null || paise === undefined) return ''
  return (paise % 100 === 0 ? wholeRupees : withPaise).format(paise / 100)
}

/** 12 → "12 reviews", 1 → "1 review" */
export const pluralize = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
