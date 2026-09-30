/**
 * The admin sidebar. `part` marks screens still being built in M5, which
 * show a placeholder until then.
 */
export const ADMIN_NAV = [
  {
    title: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: 'grid', end: true }],
  },
  {
    title: 'Sales',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: 'box' },
      { to: '/admin/customers', label: 'Customers', icon: 'users', part: 6 },
      { to: '/admin/coupons', label: 'Coupons', icon: 'tag', part: 6 },
      { to: '/admin/reports', label: 'Reports', icon: 'chart' },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { to: '/admin/products', label: 'Products', icon: 'layers' },
      { to: '/admin/inventory', label: 'Inventory', icon: 'archive', part: 6 },
      { to: '/admin/catalog', label: 'Catalog settings', icon: 'filter' },
    ],
  },
  {
    title: 'Watches',
    items: [
      { to: '/admin/watches', label: 'Watch models', icon: 'watch', part: 5 },
      { to: '/admin/compatibility', label: 'Compatibility', icon: 'link', part: 5 },
    ],
  },
]

export const PENDING_SCREENS = ADMIN_NAV.flatMap((group) => group.items).filter((item) => item.part)
