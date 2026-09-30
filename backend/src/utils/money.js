/**
 * All money is stored and sent over the API as integer paise
 * (₹2,499.00 = 249900). Floats are never used for amounts.
 */
const rupeesToPaise = (rupees) => Math.round(Number(rupees) * 100);

const paiseToRupees = (paise) => paise / 100;

const isValidPaise = (value) => Number.isInteger(value) && value >= 0;

const wholeRupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

/** 149900 → "₹1,499", 149950 → "₹1,499.50" (for messages shown to customers) */
const formatRupees = (paise) => (paise % 100 === 0 ? wholeRupees : withPaise).format(paise / 100);

module.exports = {
  rupeesToPaise,
  paiseToRupees,
  isValidPaise,
  formatRupees,
};
