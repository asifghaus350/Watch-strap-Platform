/**
 * Staff roles (D45), the same rules as backend/src/constants/permissions.js.
 * "admin" (the owner) may do everything; operations and support get the
 * areas listed. The server checks every request; this only shapes the panel.
 */
export const STAFF_ROLES = ['admin', 'operations', 'support']

const ACCESS = {
  dashboard: ['operations', 'support'],
  orders: ['operations', 'support'],
  fulfilment: ['operations'],
  catalog: ['operations'],
  inventory: ['operations'],
  customers: ['support'],
  reviews: ['support'],
  community: ['support'],
}

export const ROLE_LABELS = {
  customer: 'Customer',
  admin: 'Admin',
  operations: 'Operations',
  support: 'Support',
}

export const isStaff = (user) => STAFF_ROLES.includes(user?.role)

/** May this user work in an area? 'admin' means the owner only. */
export const can = (user, area) => user?.role === 'admin' || (ACCESS[area] ?? []).includes(user?.role)
