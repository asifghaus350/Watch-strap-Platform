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

export const validateRegister = ({ name, email, password }) => {
  const errors = {}
  if (name.trim().length < 2) errors.name = 'Name must be at least 2 characters'
  else if (name.trim().length > 100) errors.name = 'Name cannot exceed 100 characters'
  Object.assign(errors, validateLogin({ email, password }))
  if (password && password.length < 8) errors.password = 'Password must be at least 8 characters'
  return errors
}
