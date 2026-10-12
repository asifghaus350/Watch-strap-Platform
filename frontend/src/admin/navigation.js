/** The admin sidebar, grouped as on the dashboard. */
export const ADMIN_NAV = [
  {
    title: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: 'grid', end: true }],
  },
  {
    title: 'Sales',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: 'box' },
      { to: '/admin/customers', label: 'Customers', icon: 'users' },
      { to: '/admin/coupons', label: 'Coupons', icon: 'tag' },
      { to: '/admin/promotions', label: 'Promotions', icon: 'gift' },
      { to: '/admin/sets', label: 'Sets', icon: 'layers' },
      { to: '/admin/reviews', label: 'Reviews', icon: 'sparkle' },
      { to: '/admin/reports', label: 'Reports', icon: 'chart' },
    ],
  },
  {
    title: 'Community',
    items: [
      { to: '/admin/support', label: 'Support requests', icon: 'help' },
      { to: '/admin/gallery', label: 'Customer gallery', icon: 'grid' },
      { to: '/admin/newsletter', label: 'Newsletter', icon: 'mail' },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { to: '/admin/products', label: 'Products', icon: 'layers' },
      { to: '/admin/inventory', label: 'Inventory', icon: 'archive' },
      { to: '/admin/catalog', label: 'Catalog settings', icon: 'filter' },
    ],
  },
  {
    title: 'Watches',
    items: [
      { to: '/admin/watches', label: 'Watch models', icon: 'watch' },
      { to: '/admin/compatibility', label: 'Compatibility', icon: 'link' },
    ],
  },
  {
    title: 'Content',
    items: [
      { to: '/admin/pages', label: 'Pages', icon: 'layers' },
      { to: '/admin/blog', label: 'Blog', icon: 'edit' },
      { to: '/admin/faq', label: 'FAQ', icon: 'help' },
    ],
  },
  {
    title: 'Store',
    items: [
      { to: '/admin/settings', label: 'Store settings', icon: 'settings' },
      { to: '/admin/homepage', label: 'Homepage', icon: 'home' },
      { to: '/admin/activity', label: 'Activity log', icon: 'clock' },
    ],
  },
]
