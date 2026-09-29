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
