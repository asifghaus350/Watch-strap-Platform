import axios from 'axios'

const TOKEN_KEY = 'ws_token'

export const tokenStorage = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set: (token) => {
    try {
      localStorage.setItem(TOKEN_KEY, token)
    } catch {
      // Storage unavailable (private mode): the session lasts until reload.
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      // ignore
    }
  },
}

/**
 * Error thrown by every API call. `status` is the HTTP status (0 for network
 * failures) and `fieldErrors` maps field names to validation messages.
 */
export class ApiError extends Error {
  constructor(message, status = 0, fieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export const toApiError = (error) => {
  if (!error.response) {
    return new ApiError('Could not reach the server. Check your connection and try again.')
  }

  const { status, data } = error.response
  const fieldErrors = {}

  for (const item of data?.errors || []) {
    if (item.field && !fieldErrors[item.field]) fieldErrors[item.field] = item.message
  }

  return new ApiError(data?.message || 'Something went wrong. Please try again.', status, fieldErrors)
}

/**
 * "HTTP://LOCALHOST:5000/API/" → "http://localhost:5000/API". Axios refuses
 * a protocol written in capitals ("Unsupported protocol HTTP:") without
 * sending anything, so a mistyped .env would look like the server is down.
 * The scheme and host are lowercased; the path is kept as written.
 */
export const normalizeBaseUrl = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return 'http://localhost:5000/api'
  try {
    return new URL(raw).href.replace(/\/+$/, '')
  } catch {
    return raw
  }
}

export const api = axios.create({
  baseURL: normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL),
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = tokenStorage.get()
  // A request may bring its own token (a guest checkout's order link).
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Listeners (the auth context) are told when the server rejects the token.
const unauthorizedListeners = new Set()
export const onUnauthorized = (listener) => {
  unauthorizedListeners.add(listener)
  return () => unauthorizedListeners.delete(listener)
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // A failed file download carries its JSON error as a Blob; read it so
    // the message is the server's, not a generic one.
    const data = error.response?.data
    if (typeof Blob !== 'undefined' && data instanceof Blob && data.type.includes('json')) {
      try {
        error.response.data = JSON.parse(await data.text())
      } catch {
        // Keep the generic message.
      }
    }
    const apiError = toApiError(error)
    // Only the account's own token signs the visitor out (not a guest order link).
    const stored = tokenStorage.get()
    const sent = error.config?.headers?.Authorization
    if (apiError.status === 401 && stored && (!sent || sent === `Bearer ${stored}`)) {
      unauthorizedListeners.forEach((listener) => listener())
    }
    return Promise.reject(apiError)
  }
)

/** Returns the full envelope body: { success, message, data, meta }. */
export const request = async (config) => (await api.request(config)).data

/**
 * Drops empty values so URLs stay clean:
 * { search: '', page: 1 } → { page: 1 }
 */
export const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  )
