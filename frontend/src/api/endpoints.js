import { api, request, cleanParams } from './client'
import { guestOrderHeaders } from '../utils/guestOrders'

/*
 * One function per backend endpoint used by the storefront. Each returns
 * the response envelope ({ data, meta, message }).
 */

export const authApi = {
  login: (body) => request({ method: 'post', url: '/auth/login', data: body }),
  register: (body) => request({ method: 'post', url: '/auth/register', data: body }),
  logout: () => request({ method: 'post', url: '/auth/logout' }),
  /** Ends every session of the account, this one included. */
  logoutAll: () => request({ method: 'post', url: '/auth/logout-all' }),
  googleConfig: () => request({ url: '/auth/google/config' }),
  /** Google's ID token from its button; returns { user, token, created }. */
  google: (credential) => request({ method: 'post', url: '/auth/google', data: { credential } }),
  profile: () => request({ url: '/auth/profile' }),
  requestOtp: (phone) => request({ method: 'post', url: '/auth/otp/request', data: { phone } }),
  verifyOtp: (body) => request({ method: 'post', url: '/auth/otp/verify', data: body }),
  forgotPassword: (email) => request({ method: 'post', url: '/auth/forgot-password', data: { email } }),
  /** Sets the password from an emailed link; returns { user, token }. */
  resetPassword: (token, password) => request({ method: 'post', url: '/auth/reset-password', data: { token, password } }),
  verifyEmail: (token) => request({ method: 'post', url: '/auth/verify-email', data: { token } }),
  /** The second step of a staff sign-in: { challenge, code } gives { user, token }. */
  completeTwoFactor: (challenge, code) => request({ method: 'post', url: '/auth/login/2fa', data: { challenge, code } }),
  twoFactorStatus: () => request({ url: '/auth/2fa' }),
  twoFactorSetup: () => request({ method: 'post', url: '/auth/2fa/setup' }),
  twoFactorEnable: (code) => request({ method: 'post', url: '/auth/2fa/enable', data: { code } }),
  /** { password?, code } */
  twoFactorDisable: (body) => request({ method: 'post', url: '/auth/2fa/disable', data: body }),
  twoFactorRecoveryCodes: (code) => request({ method: 'post', url: '/auth/2fa/recovery-codes', data: { code } }),
  resendVerification: () => request({ method: 'post', url: '/auth/verify-email/resend' }),
  /** { name?, email?, currentPassword?, avatar? } */
  updateProfile: (body) => request({ method: 'put', url: '/auth/profile', data: body }),
  /** { currentPassword?, newPassword }: returns a fresh { user, token }. */
  changePassword: (body) => request({ method: 'put', url: '/auth/change-password', data: body }),
  /** Closes the account (customer item 7): { password? } → { keptOrders }. */
  deleteAccount: (password) => request({ method: 'delete', url: '/auth/account', data: password ? { password } : {} }),
  uploadAvatar: (file) => {
    const form = new FormData()
    form.append('images', file)
    return request({ method: 'post', url: '/uploads/avatar', data: form })
  },
}

export const newsletterApi = {
  subscribe: (email, source) => request({ method: 'post', url: '/newsletter/subscribe', data: { email, source } }),
  unsubscribe: (token) => request({ method: 'post', url: '/newsletter/unsubscribe', data: { token } }),
}

export const galleryApi = {
  /** Approved photos, with meta. */
  list: (params) => request({ url: '/gallery', params: cleanParams(params) }),
  mine: () => request({ url: '/gallery/mine' }),
  /** Straps from delivered orders, to tag a photo with. */
  myStraps: () => request({ url: '/gallery/my-straps' }),
  upload: (file) => {
    const form = new FormData()
    form.append('images', file)
    return request({ method: 'post', url: '/uploads/gallery', data: form })
  },
  /** { image, caption?, watchName?, productId? } */
  submit: (body) => request({ method: 'post', url: '/gallery', data: body }),
  remove: (id) => request({ method: 'delete', url: `/gallery/${id}` }),
}

export const supportApi = {
  /** The contact form: { name?, email?, phone?, topic, orderId?, subject, message } */
  create: (body) => request({ method: 'post', url: '/support', data: body }),
  mine: () => request({ url: '/support/mine' }),
  get: (id) => request({ url: `/support/mine/${id}` }),
  reply: (id, message) => request({ method: 'post', url: `/support/mine/${id}/replies`, data: { message } }),
  /** A guest's request through the private link from the contact form and emails. */
  byKey: (number, key) => request({ url: `/support/requests/${number}`, params: { key } }),
  replyByKey: (number, key, message) => request({ method: 'post', url: `/support/requests/${number}/replies`, data: { key, message } }),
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

export const myWatchesApi = {
  list: () => request({ url: '/my-watches' }),
  /** { nickname?, brand?, series?, model?, size?, lugWidth? } */
  add: (body) => request({ method: 'post', url: '/my-watches', data: body }),
  rename: (id, nickname) => request({ method: 'patch', url: `/my-watches/${id}`, data: { nickname } }),
  remove: (id) => request({ method: 'delete', url: `/my-watches/${id}` }),
  /** Does this variant fit each saved watch? [{ watch, fits: true | false | null }] */
  fits: (variantId) => request({ url: '/my-watches/fits', params: { variantId } }),
}

/** Strap sets: a few straps for one price. */
export const bundleApi = {
  list: (params) => request({ url: '/bundles', params: cleanParams(params) }),
  bySlug: (slug) => request({ url: `/bundles/slug/${encodeURIComponent(slug)}` }),
}

export const stockAlertApi = {
  /** Email me when this sold-out variant is back; email only for guests and accounts without one. */
  create: (variantId, email) => request({ method: 'post', url: '/stock-alerts', data: email ? { variantId, email } : { variantId } }),
  mine: () => request({ url: '/stock-alerts/mine' }),
  cancel: (id) => request({ method: 'delete', url: `/stock-alerts/${id}` }),
}

export const searchApi = {
  /** { products, watches, categories, lugWidths } for the search box. */
  suggest: (q, signal) => request({ url: '/search/suggest', params: { q }, signal }),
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
  /** A set: [{ variantId, quantity }], all added or none. */
  addMany: (items) => request({ method: 'post', url: '/cart/items/bulk', data: { items } }),
  update: (variantId, quantity) => request({ method: 'put', url: `/cart/items/${variantId}`, data: { quantity } }),
  remove: (variantId) => request({ method: 'delete', url: `/cart/items/${variantId}` }),
  clear: () => request({ method: 'delete', url: '/cart' }),
  merge: (items) => request({ method: 'post', url: '/cart/merge', data: { items } }),
  preview: (items) => request({ method: 'post', url: '/cart/preview', data: { items } }),
  /** The cart reminder email's link (E50): no more reminders for this account. */
  remindersOff: (userId, key) => request({ method: 'post', url: '/cart/reminders/off', data: { userId, key } }),
}

export const wishlistApi = {
  get: () => request({ url: '/wishlist' }),
  add: (productId) => request({ method: 'post', url: `/wishlist/${productId}` }),
  remove: (productId) => request({ method: 'delete', url: `/wishlist/${productId}` }),
}

export const orderApi = {
  quote: (couponCode) => request({ method: 'post', url: '/orders/quote', data: couponCode ? { couponCode } : {} }),
  /** Guest checkout: the browser cart priced ({ items, couponCode? }). */
  guestQuote: (body) => request({ method: 'post', url: '/orders/guest/quote', data: body }),
  /** Guest checkout: { items, email, address fields, paymentMethod, … } → { order, guestToken }. */
  placeGuest: (body, idempotencyKey) =>
    request({ method: 'post', url: '/orders/guest', data: body, headers: { 'Idempotency-Key': idempotencyKey } }),
  /** An order's progress by its number and the email or mobile used for it. */
  track: (body) => request({ method: 'post', url: '/orders/track', data: body }),
  /** `idempotencyKey` makes a retried checkout return the same order. */
  place: (body, idempotencyKey) =>
    request({ method: 'post', url: '/orders', data: body, headers: { 'Idempotency-Key': idempotencyKey } }),
  list: (params) => request({ url: '/orders', params: cleanParams(params) }),
  /** `guestLink`: the customer's view, opened with this browser's guest order link when it has one. */
  get: (id, { guestLink = false } = {}) => request({ url: `/orders/${id}`, headers: guestLink ? guestOrderHeaders(id) : undefined }),
  cancel: (id, reason) =>
    request({ method: 'patch', url: `/orders/${id}/cancel`, data: reason ? { reason } : {}, headers: guestOrderHeaders(id) }),
  /** Turn this order's WhatsApp updates off (or back on). */
  setWhatsApp: (id, enabled) =>
    request({ method: 'patch', url: `/orders/${id}/whatsapp`, data: { enabled }, headers: guestOrderHeaders(id) }),
  /** Vintage holds (M11 Part 4): { items?, holdKey? } → { minutes, holds, reserved }. */
  hold: (body) => request({ method: 'post', url: '/orders/hold', data: body }),
  releaseHold: (holdKey) => request({ method: 'delete', url: '/orders/hold', data: holdKey ? { holdKey } : {} }),
  /** The GST invoice PDF as a Blob (owner, guest link or staff). */
  invoice: async (id, { guestLink = false } = {}) => {
    const response = await api.get(`/orders/${id}/invoice`, { responseType: 'blob', headers: guestLink ? guestOrderHeaders(id) : undefined })
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')
    return { blob: response.data, filename: match?.[1] ?? 'invoice.pdf' }
  },
  /** Staff who pack orders: the packing slip PDF as a Blob. */
  packingSlip: async (id) => {
    const response = await api.get(`/orders/${id}/packing-slip`, { responseType: 'blob' })
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')
    return { blob: response.data, filename: match?.[1] ?? 'packing-slip.pdf' }
  },
  /** Return request (customer item 6): { items: [{ index, quantity }], reason, details?, images? }. */
  requestReturn: (id, body) => request({ method: 'post', url: `/orders/${id}/returns`, data: body, headers: guestOrderHeaders(id) }),
  /** "Buy again" (E49): the order's items back in the cart → { cart, added, skipped }. */
  buyAgain: (id) => request({ method: 'post', url: `/orders/${id}/buy-again` }),
  /** A completed return's GST credit note PDF as a Blob (E51). */
  creditNote: async (id, returnId) => {
    const response = await api.get(`/orders/${id}/returns/${returnId}/credit-note`, { responseType: 'blob', headers: guestOrderHeaders(id) })
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')
    return { blob: response.data, filename: match?.[1] ?? 'credit-note.pdf' }
  },
  /** Withdraw a return request the team has not answered yet. */
  cancelReturn: (id, returnId) => request({ method: 'patch', url: `/orders/${id}/returns/${returnId}/cancel`, headers: guestOrderHeaders(id) }),
  /** Staff: each watch unit's serial number, [{ index, serialNumbers }]. */
  setSerials: (id, items) => request({ method: 'patch', url: `/orders/${id}/serials`, data: { items } }),
  /** Staff: move an order along its lifecycle; marking it shipped may carry the courier details. */
  setStatus: (id, status, note, shipment) =>
    request({ method: 'patch', url: `/orders/${id}/status`, data: { status, ...(note ? { note } : {}), ...(shipment ? { shipment } : {}) } }),
  /** Staff: type in or correct the courier and tracking number. */
  setShipment: (id, shipment) => request({ method: 'patch', url: `/orders/${id}/shipment`, data: shipment }),
  /** Staff: book the parcel with Shiprocket (when the store has it set up). */
  bookCourier: (id) => request({ method: 'post', url: `/orders/${id}/shipment/book` }),
  /** Staff: send a failed email, SMS or WhatsApp update again. */
  resendUpdate: (id, channel, event) => request({ method: 'post', url: `/orders/${id}/updates/${channel}/${event}/resend` }),
}

export const paymentApi = {
  create: (orderId) => request({ method: 'post', url: '/payments/create', data: { orderId }, headers: guestOrderHeaders(orderId) }),
  /** `orderId` picks the guest checkout's token when this browser placed the order as a guest. */
  verify: (body, orderId) => request({ method: 'post', url: '/payments/verify', data: body, headers: guestOrderHeaders(orderId) }),
}

/** Catalog reference lists managed on the Catalog settings screen. */
export const CATALOG_RESOURCES = ['categories', 'collections', 'materials', 'colors', 'lug-widths']

export const adminCatalogApi = {
  products: (params) => request({ url: '/products', params: cleanParams({ ...params, includeInactive: true }) }),
  product: (id) => request({ url: `/products/${id}`, params: { includeInactive: true } }),
  createProduct: (body) => request({ method: 'post', url: '/products', data: body }),
  updateProduct: (id, body) => request({ method: 'put', url: `/products/${id}`, data: body }),
  setProductStatus: (id, isActive) => request({ method: 'patch', url: `/products/${id}/status`, data: { isActive } }),

  createVariant: (body) => request({ method: 'post', url: '/product-variants', data: body }),
  updateVariant: (id, body) => request({ method: 'put', url: `/product-variants/${id}`, data: body }),
  setVariantStatus: (id, isActive) =>
    request({ method: 'patch', url: `/product-variants/${id}/status`, data: { isActive } }),

  /** Every record of a reference list, inactive ones included. */
  list: (resource) => request({ url: `/${resource}`, params: resource === 'lug-widths' ? { includeInactive: true } : {} }),
  create: (resource, body) => request({ method: 'post', url: `/${resource}`, data: body }),
  update: (resource, id, body) => request({ method: 'put', url: `/${resource}/${id}`, data: body }),
  setStatus: (resource, id, isActive) =>
    request({ method: 'patch', url: `/${resource}/${id}/status`, data: { isActive } }),

  /** Uploads image files; resolves to [{ url, ... }]. */
  uploadImages: (files) => {
    const form = new FormData()
    for (const file of files) form.append('images', file)
    return request({ method: 'post', url: '/uploads', data: form })
  },
}

/** Watch Reborn back office (M11): watches, their dial-colour variants and brands. */
/** Watch Reborn storefront (M11 Part 2). Filters are comma lists: { brand: 'titan,casio' }. */
export const rebornApi = {
  home: () => request({ url: '/reborn/home' }),
  watches: (params) => request({ url: '/reborn/watches', params: cleanParams(params) }),
  watch: (slug) => request({ url: `/reborn/watches/${encodeURIComponent(slug)}` }),
  brands: () => request({ url: '/reborn/brands' }),
  brand: (slug) => request({ url: `/reborn/brands/${encodeURIComponent(slug)}` }),
  tiles: (placement) => request({ url: '/promo-tiles', params: { placement } }),
}

/** Dispatch day and delivery window for a PIN code (M11 Part 3). */
export const deliveryApi = {
  estimate: (pin) => request({ url: '/delivery/estimate', params: { pin } }),
}

export const adminPromoTileApi = {
  list: (params) => request({ url: '/promo-tiles/admin', params: cleanParams(params) }),
  create: (body) => request({ method: 'post', url: '/promo-tiles/admin', data: body }),
  update: (id, body) => request({ method: 'put', url: `/promo-tiles/admin/${id}`, data: body }),
  setStatus: (id, isActive) => request({ method: 'patch', url: `/promo-tiles/admin/${id}/status`, data: { isActive } }),
  remove: (id) => request({ method: 'delete', url: `/promo-tiles/admin/${id}` }),
}

export const adminRebornApi = {
  watches: (params) => request({ url: '/reborn/admin/watches', params: cleanParams(params) }),
  watch: (id) => request({ url: `/reborn/admin/watches/${id}` }),
  createWatch: (body) => request({ method: 'post', url: '/reborn/admin/watches', data: body }),
  updateWatch: (id, body) => request({ method: 'put', url: `/reborn/admin/watches/${id}`, data: body }),
  setWatchStatus: (id, isActive) => request({ method: 'patch', url: `/reborn/admin/watches/${id}/status`, data: { isActive } }),
  addVariant: (watchId, body) => request({ method: 'post', url: `/reborn/admin/watches/${watchId}/variants`, data: body }),
  updateVariant: (id, body) => request({ method: 'put', url: `/reborn/admin/variants/${id}`, data: body }),
  setVariantStatus: (id, isActive) => request({ method: 'patch', url: `/reborn/admin/variants/${id}/status`, data: { isActive } }),
  makers: () => request({ url: '/watch-makers' }),
  createMaker: (body) => request({ method: 'post', url: '/watch-makers', data: body }),
  updateMaker: (id, body) => request({ method: 'put', url: `/watch-makers/${id}`, data: body }),
  setMakerStatus: (id, isActive) => request({ method: 'patch', url: `/watch-makers/${id}/status`, data: { isActive } }),
}

const ALL = { includeInactive: true }

/** The watch hierarchy (brand → series → model → size), inactive records included. */
export const adminWatchApi = {
  brands: () => request({ url: '/watch-brands', params: ALL }),
  series: (brandId) => request({ url: `/watch-brands/${brandId}/series`, params: ALL }),
  models: (seriesId) => request({ url: `/watch-series/${seriesId}/models`, params: ALL }),
  sizes: (modelId) => request({ url: `/watch-models/${modelId}/sizes`, params: ALL }),

  createBrand: (body) => request({ method: 'post', url: '/watch-brands', data: body }),
  createSeries: (brandId, body) => request({ method: 'post', url: `/watch-brands/${brandId}/series`, data: body }),
  createModel: (seriesId, body) => request({ method: 'post', url: '/watch-models', data: { ...body, seriesId } }),
  createSize: (modelId, body) => request({ method: 'post', url: `/watch-models/${modelId}/sizes`, data: body }),

  /** level: 'watch-brands' | 'watch-series' | 'watch-models' | 'watch-sizes' */
  update: (level, id, body) => request({ method: 'put', url: `/${level}/${id}`, data: body }),
  setStatus: (level, id, isActive) => request({ method: 'patch', url: `/${level}/${id}/status`, data: { isActive } }),
}

export const adminCompatibilityApi = {
  list: (params) => request({ url: '/compatibility/mappings', params: cleanParams(params) }),
  createBulk: (mappings) => request({ method: 'post', url: '/compatibility/mappings/bulk', data: { mappings } }),
  update: (id, body) => request({ method: 'put', url: `/compatibility/mappings/${id}`, data: body }),
  deactivate: (id) => request({ method: 'delete', url: `/compatibility/mappings/${id}` }),
}

export const adminInventoryApi = {
  list: (params) => request({ url: '/inventory', params: cleanParams(params) }),
  /** change is signed: +10 received, -2 damaged. */
  adjust: (body) => request({ method: 'post', url: '/inventory/adjust', data: body }),
  history: (variantId, params) => request({ url: `/inventory/${variantId}/history`, params: cleanParams(params) }),
  /** A CSV's text: what it would change (nothing saved). */
  bulkPreview: (csv) => request({ method: 'post', url: '/inventory/bulk-update/preview', data: { csv } }),
  /** Saves the changes; refused while any row has a problem. */
  bulkApply: (csv) => request({ method: 'post', url: '/inventory/bulk-update', data: { csv } }),
}

export const adminUserApi = {
  list: (params) => request({ url: '/users', params: cleanParams(params) }),
  get: (id) => request({ url: `/users/${id}` }),
  create: (body) => request({ method: 'post', url: '/users', data: body }),
  update: (id, body) => request({ method: 'put', url: `/users/${id}`, data: body }),
  setStatus: (id, isActive) => request({ method: 'patch', url: `/users/${id}/status`, data: { isActive } }),
  /** Owner only: close a customer's account at their request → { keptOrders, closedName }. */
  close: (id) => request({ method: 'post', url: `/users/${id}/close` }),
}

export const couponApi = {
  /** Coupons the store shows on the site ("Offers available", public). */
  offers: () => request({ url: '/coupons/offers' }),
}

export const adminCouponApi = {
  list: (params) => request({ url: '/coupons', params: cleanParams(params) }),
  create: (body) => request({ method: 'post', url: '/coupons', data: body }),
  update: (id, body) => request({ method: 'put', url: `/coupons/${id}`, data: body }),
  setStatus: (id, isActive) => request({ method: 'patch', url: `/coupons/${id}/status`, data: { isActive } }),
}

export const adminApi = {
  dashboard: () => request({ url: '/admin/dashboard' }),
  salesReport: (params) => request({ url: '/admin/reports/sales', params: cleanParams(params) }),
  /** The same report as a CSV file (Blob), for download. */
  salesCsv: async (params) =>
    (await api.get('/admin/reports/sales', { params: { ...cleanParams(params), format: 'csv' }, responseType: 'blob' })).data,
}

export const reviewApi = {
  /** Approved reviews of a product, with { summary, items } and meta. */
  forProduct: (productId, params) => request({ url: `/products/${productId}/reviews`, params: cleanParams(params) }),
  mine: () => request({ url: '/reviews/mine' }),
  /** Store rating and the latest good reviews, for the homepage. */
  highlights: (limit) => request({ url: '/reviews/highlights', params: cleanParams({ limit }) }),
  create: (body) => request({ method: 'post', url: '/reviews', data: body }),
  update: (id, body) => request({ method: 'put', url: `/reviews/${id}`, data: body }),
  uploadPhotos: (files) => {
    const form = new FormData()
    for (const file of files) form.append('images', file)
    return request({ method: 'post', url: '/uploads/reviews', data: form })
  },
}

export const promotionApi = {
  /** Offers running now (public). */
  live: () => request({ url: '/promotions/live' }),
}

export const adminPromotionApi = {
  list: (params) => request({ url: '/promotions', params: cleanParams(params) }),
  get: (id) => request({ url: `/promotions/${id}` }),
  create: (body) => request({ method: 'post', url: '/promotions', data: body }),
  update: (id, body) => request({ method: 'put', url: `/promotions/${id}`, data: body }),
  setStatus: (id, isActive) => request({ method: 'patch', url: `/promotions/${id}/status`, data: { isActive } }),
  variantBySku: (sku) => request({ url: `/product-variants/sku/${encodeURIComponent(sku)}` }),
}

export const adminBundleApi = {
  list: (params) => request({ url: '/bundles/all', params: cleanParams(params) }),
  get: (id) => request({ url: `/bundles/${id}` }),
  create: (body) => request({ method: 'post', url: '/bundles', data: body }),
  update: (id, body) => request({ method: 'put', url: `/bundles/${id}`, data: body }),
  setStatus: (id, isActive) => request({ method: 'patch', url: `/bundles/${id}/status`, data: { isActive } }),
  remove: (id) => request({ method: 'delete', url: `/bundles/${id}` }),
}

export const contentApi = {
  pages: () => request({ url: '/pages' }),
  page: (slug) => request({ url: `/pages/slug/${encodeURIComponent(slug)}` }),
  posts: (params) => request({ url: '/blog', params: cleanParams(params) }),
  post: (slug) => request({ url: `/blog/slug/${encodeURIComponent(slug)}` }),
  tags: () => request({ url: '/blog/tags' }),
  faqs: () => request({ url: '/faqs' }),
}

/** Admin: pages, blog posts and FAQs, drafts and hidden ones included. */
export const adminContentApi = {
  pages: (params) => request({ url: '/pages', params: cleanParams({ ...params, includeDrafts: true }) }),
  page: (id) => request({ url: `/pages/${id}` }),
  createPage: (body) => request({ method: 'post', url: '/pages', data: body }),
  updatePage: (id, body) => request({ method: 'put', url: `/pages/${id}`, data: body }),
  setPageStatus: (id, status) => request({ method: 'patch', url: `/pages/${id}/status`, data: { status } }),
  posts: (params) => request({ url: '/blog', params: cleanParams({ ...params, includeDrafts: true }) }),
  post: (id) => request({ url: `/blog/${id}` }),
  createPost: (body) => request({ method: 'post', url: '/blog', data: body }),
  updatePost: (id, body) => request({ method: 'put', url: `/blog/${id}`, data: body }),
  setPostStatus: (id, status) => request({ method: 'patch', url: `/blog/${id}/status`, data: { status } }),
  faqs: () => request({ url: '/faqs', params: { includeInactive: true } }),
  createFaq: (body) => request({ method: 'post', url: '/faqs', data: body }),
  updateFaq: (id, body) => request({ method: 'put', url: `/faqs/${id}`, data: body }),
  setFaqStatus: (id, isActive) => request({ method: 'patch', url: `/faqs/${id}/status`, data: { isActive } }),
}

export const settingsApi = {
  get: () => request({ url: '/settings' }),
  /** Admin: partial update. homepageSections, when sent, is the full list in order. */
  update: (body) => request({ method: 'put', url: '/settings', data: body }),
}

export const adminActivityApi = {
  list: (params) => request({ url: '/admin/activity', params: cleanParams(params) }),
}

export const adminReviewApi = {
  list: (params) => request({ url: '/reviews', params: cleanParams(params) }),
  setStatus: (id, status, note) => request({ method: 'patch', url: `/reviews/${id}/status`, data: note ? { status, note } : { status } }),
}

export const adminExportApi = {
  /**
   * One of the CSV exports (customers, inventory, subscribers,
   * promotion-usage) with list filters. Returns { blob, filename, rows }.
   */
  download: async (kind, params) => {
    const response = await api.get(`/admin/exports/${kind}`, { params: cleanParams(params), responseType: 'blob' })
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')
    return { blob: response.data, filename: match?.[1] ?? `${kind}.csv`, rows: Number(response.headers['x-row-count'] ?? 0) }
  },
}

export const adminGalleryApi = {
  list: (params) => request({ url: '/gallery/manage', params: cleanParams(params) }),
  setStatus: (id, status, note) => request({ method: 'patch', url: `/gallery/${id}/status`, data: note ? { status, note } : { status } }),
}

export const adminSupportApi = {
  list: (params) => request({ url: '/support', params: cleanParams(params) }),
  get: (id) => request({ url: `/support/${id}` }),
  reply: (id, body) => request({ method: 'post', url: `/support/${id}/replies`, data: body }),
  setStatus: (id, status) => request({ method: 'patch', url: `/support/${id}/status`, data: { status } }),
}

/** Return requests (customer item 6): decide, then complete once the parcel is back. */
export const adminReturnsApi = {
  list: (params) => request({ url: '/returns', params: cleanParams(params) }),
  get: (id) => request({ url: `/returns/${id}` }),
  approve: (id, message) => request({ method: 'patch', url: `/returns/${id}/approve`, data: message ? { message } : {} }),
  reject: (id, message) => request({ method: 'patch', url: `/returns/${id}/reject`, data: { message } }),
  /** { refundAmount? (paise), note? }: stock back in and the refund out. */
  complete: (id, body) => request({ method: 'patch', url: `/returns/${id}/complete`, data: body }),
  /** The return's GST credit note PDF as a Blob (E51). */
  creditNote: async (id) => {
    const response = await api.get(`/returns/${id}/credit-note`, { responseType: 'blob' })
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')
    return { blob: response.data, filename: match?.[1] ?? 'credit-note.pdf' }
  },
}

export const adminNewsletterApi = {
  list: (params) => request({ url: '/newsletter/subscribers', params: cleanParams(params) }),
  setStatus: (id, status) => request({ method: 'patch', url: `/newsletter/subscribers/${id}/status`, data: { status } }),
  /** Newsletters to the subscribers: drafts, a test to the admin, then one send. */
  campaigns: () => request({ url: '/newsletters' }),
  createCampaign: (body) => request({ method: 'post', url: '/newsletters', data: body }),
  updateCampaign: (id, body) => request({ method: 'put', url: `/newsletters/${id}`, data: body }),
  deleteCampaign: (id) => request({ method: 'delete', url: `/newsletters/${id}` }),
  testCampaign: (id) => request({ method: 'post', url: `/newsletters/${id}/test`, data: {} }),
  sendCampaign: (id) => request({ method: 'post', url: `/newsletters/${id}/send` }),
}

export const addressApi = {
  list: () => request({ url: '/addresses' }),
  create: (body) => request({ method: 'post', url: '/addresses', data: body }),
  update: (id, body) => request({ method: 'put', url: `/addresses/${id}`, data: body }),
  remove: (id) => request({ method: 'delete', url: `/addresses/${id}` }),
  setDefault: (id) => request({ method: 'patch', url: `/addresses/${id}/default` }),
}
