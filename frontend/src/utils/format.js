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

/** "9845012345" → "+91 98450 12345" */
export const formatPhone = (phone) => (phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : '')

/** How an account is shown when a name is not enough: its email, else its mobile number. */
export const accountContact = (user) => user?.email || formatPhone(user?.phone)

/** 12 → "12 reviews", 1 → "1 review" */
export const pluralize = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

/** How an applied offer reads in the cart and on orders: a strap set says so. */
export const offerTitle = (promotion) => (promotion.type === 'set' ? `Set: ${promotion.title}` : promotion.title)

const deliveryDay = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "Tue, 17 Nov - Thu, 19 Nov", or one day. */
export const deliveryWindow = ({ from, by }) => (from === by ? deliveryDay(by) : `${deliveryDay(from)} - ${deliveryDay(by)}`)
