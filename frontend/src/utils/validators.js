/**
 * Client-side checks that mirror the backend rules, so customers see
 * mistakes before submitting. The server still validates everything.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const validateLogin = ({ email, password }) => {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your email'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address'
  if (!password) errors.password = 'Enter your password'
  return errors
}

/** "+91 98765-43210" → "9876543210" (same rule as the API). */
export const normalizePhone = (value) =>
  value.replace(/[\s()-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')

export const validateAddress = ({ fullName, phone, addressLine1, city, state, postalCode }) => {
  const errors = {}
  if (!fullName.trim()) errors.fullName = 'Enter the full name'
  if (!/^[6-9]\d{9}$/.test(normalizePhone(phone))) errors.phone = 'Enter a valid 10-digit mobile number'
  if (!addressLine1.trim()) errors.addressLine1 = 'Enter the house number and street'
  if (!city.trim()) errors.city = 'Enter the city'
  if (!state) errors.state = 'Choose a state'
  if (!/^[1-9]\d{5}$/.test(postalCode.replace(/\s/g, ''))) errors.postalCode = 'Enter a valid 6-digit PIN code'
  return errors
}

export const validateRegister = ({ name, email, password }) => {
  const errors = {}
  if (name.trim().length < 2) errors.name = 'Name must be at least 2 characters'
  else if (name.trim().length > 100) errors.name = 'Name cannot exceed 100 characters'
  Object.assign(errors, validateLogin({ email, password }))
  if (password && password.length < 8) errors.password = 'Password must be at least 8 characters'
  return errors
}
