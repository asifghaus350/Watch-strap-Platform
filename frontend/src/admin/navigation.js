/**
 * The admin sidebar, grouped as on the dashboard. `area` is who may open
 * the screen (utils/permissions.js; 'admin' means the owner only).
 */
export const ADMIN_NAV = [
  {
    title: 'Overview',
    items: [{ to: '/admin', area: 'dashboard', label: 'Dashboard', icon: 'grid', end: true }],
  },
  {
    title: 'Sales',
    items: [
      { to: '/admin/orders', area: 'orders', label: 'Orders', icon: 'box' },
      { to: '/admin/returns', area: 'orders', label: 'Returns', icon: 'undo' },
      { to: '/admin/customers', area: 'customers', label: 'Customers', icon: 'users' },
      { to: '/admin/coupons', area: 'admin', label: 'Coupons', icon: 'tag' },
      { to: '/admin/promotions', area: 'admin', label: 'Promotions', icon: 'gift' },
      { to: '/admin/sets', area: 'catalog', label: 'Sets', icon: 'layers' },
      { to: '/admin/reviews', area: 'reviews', label: 'Reviews', icon: 'sparkle' },
      { to: '/admin/reports', area: 'admin', label: 'Reports', icon: 'chart' },
    ],
  },
  {
    title: 'Community',
    items: [
      { to: '/admin/support', area: 'community', label: 'Support requests', icon: 'help' },
      { to: '/admin/gallery', area: 'community', label: 'Customer gallery', icon: 'grid' },
      { to: '/admin/newsletter', area: 'admin', label: 'Newsletter', icon: 'mail' },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { to: '/admin/products', area: 'catalog', label: 'Products', icon: 'layers' },
      { to: '/admin/inventory', area: 'inventory', label: 'Inventory', icon: 'archive' },
      { to: '/admin/catalog', area: 'catalog', label: 'Catalog settings', icon: 'filter' },
    ],
  },
  {
    title: 'Watch Reborn',
    items: [
      { to: '/admin/reborn/watches', area: 'catalog', label: 'Watches', icon: 'watch' },
      { to: '/admin/reborn/brands', area: 'catalog', label: 'Watch brands', icon: 'tag' },
      { to: '/admin/reborn/tiles', area: 'catalog', label: 'Promo tiles', icon: 'grid' },
    ],
  },
  {
    title: 'Strap finder',
    items: [
      { to: '/admin/watches', area: 'catalog', label: 'Watch models', icon: 'watch' },
      { to: '/admin/compatibility', area: 'catalog', label: 'Compatibility', icon: 'link' },
    ],
  },
  {
    title: 'Content',
    items: [
      { to: '/admin/pages', area: 'admin', label: 'Pages', icon: 'layers' },
      { to: '/admin/blog', area: 'admin', label: 'Blog', icon: 'edit' },
      { to: '/admin/faq', area: 'admin', label: 'FAQ', icon: 'help' },
    ],
  },
  {
    title: 'Store',
    items: [
      { to: '/admin/settings', area: 'admin', label: 'Store settings', icon: 'settings' },
      { to: '/admin/homepage', area: 'admin', label: 'Homepage', icon: 'home' },
      { to: '/admin/activity', area: 'admin', label: 'Activity log', icon: 'clock' },
      // Every staff member's own two-step sign-in.
      { to: '/admin/security', area: 'dashboard', label: 'Sign-in security', icon: 'shield' },
    ],
  },
]
