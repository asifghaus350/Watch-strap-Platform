import { request, cleanParams } from './client'

/*
 * One function per backend endpoint used by the storefront. Each returns
 * the response envelope ({ data, meta, message }).
 */

export const authApi = {
  login: (body) => request({ method: 'post', url: '/auth/login', data: body }),
  register: (body) => request({ method: 'post', url: '/auth/register', data: body }),
  logout: () => request({ method: 'post', url: '/auth/logout' }),
  profile: () => request({ url: '/auth/profile' }),
}

export const catalogApi = {
  categories: (params) => request({ url: '/categories', params: cleanParams(params) }),
  collections: () => request({ url: '/collections' }),
  materials: () => request({ url: '/materials' }),
  colors: () => request({ url: '/colors' }),
  lugWidths: () => request({ url: '/lug-widths' }),
}

export const productApi = {
  list: (params) => request({ url: '/products', params: cleanParams(params) }),
  bySlug: (slug) => request({ url: `/products/slug/${encodeURIComponent(slug)}` }),
  variantFits: (variantId) => request({ url: `/product-variants/${variantId}/compatibility` }),
}

export const watchApi = {
  brands: () => request({ url: '/watch-brands' }),
  series: (brandId) => request({ url: `/watch-brands/${brandId}/series` }),
  models: (seriesId) => request({ url: `/watch-series/${seriesId}/models` }),
  sizes: (modelId) => request({ url: `/watch-models/${modelId}/sizes` }),
}

export const compatibilityApi = {
  search: (params) => request({ url: '/compatibility/search', params: cleanParams(params) }),
}

export const cartApi = {
  get: () => request({ url: '/cart' }),
  add: (variantId, quantity) => request({ method: 'post', url: '/cart/items', data: { variantId, quantity } }),
  update: (variantId, quantity) => request({ method: 'put', url: `/cart/items/${variantId}`, data: { quantity } }),
  remove: (variantId) => request({ method: 'delete', url: `/cart/items/${variantId}` }),
  clear: () => request({ method: 'delete', url: '/cart' }),
  merge: (items) => request({ method: 'post', url: '/cart/merge', data: { items } }),
  preview: (items) => request({ method: 'post', url: '/cart/preview', data: { items } }),
}

export const wishlistApi = {
  get: () => request({ url: '/wishlist' }),
  add: (productId) => request({ method: 'post', url: `/wishlist/${productId}` }),
  remove: (productId) => request({ method: 'delete', url: `/wishlist/${productId}` }),
}

export const orderApi = {
  quote: (couponCode) => request({ method: 'post', url: '/orders/quote', data: couponCode ? { couponCode } : {} }),
  /** `idempotencyKey` makes a retried checkout return the same order. */
  place: (body, idempotencyKey) =>
    request({ method: 'post', url: '/orders', data: body, headers: { 'Idempotency-Key': idempotencyKey } }),
  list: (params) => request({ url: '/orders', params: cleanParams(params) }),
  get: (id) => request({ url: `/orders/${id}` }),
  cancel: (id, reason) => request({ method: 'patch', url: `/orders/${id}/cancel`, data: reason ? { reason } : {} }),
}

export const paymentApi = {
  create: (orderId) => request({ method: 'post', url: '/payments/create', data: { orderId } }),
  verify: (body) => request({ method: 'post', url: '/payments/verify', data: body }),
}

export const addressApi = {
  list: () => request({ url: '/addresses' }),
  create: (body) => request({ method: 'post', url: '/addresses', data: body }),
  update: (id, body) => request({ method: 'put', url: `/addresses/${id}`, data: body }),
  remove: (id) => request({ method: 'delete', url: `/addresses/${id}` }),
  setDefault: (id) => request({ method: 'patch', url: `/addresses/${id}/default` }),
}
