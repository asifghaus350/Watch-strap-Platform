/** API responses shared by the admin tests. */
export const dashboardData = (overrides = {}) => ({
  today: '2026-09-30',
  sales: {
    today: { orders: 2, revenue: 409600 },
    last7Days: { orders: 5, revenue: 1049500 },
    last30Days: { orders: 12, revenue: 2519800, averageOrderValue: 209983, revenueChange: 25.5, ordersChange: -10 },
  },
  revenueByDay: Array.from({ length: 30 }, (_, index) => ({
    date: `2026-09-${String(index + 1).padStart(2, '0')}`,
    orders: index % 3,
    revenue: (index % 3) * 99900,
  })),
  topProducts: [{ productId: 'p1', name: 'Heritage Leather', slug: 'heritage', image: null, units: 7, revenue: 1749300 }],
  lowStock: {
    count: 3,
    items: [{ variantId: 'v1', sku: 'HFL-20-TAN', productName: 'Heritage Leather', stock: 0, lowStockThreshold: 5 }],
  },
  needsAction: { toConfirm: 2, toPack: 1, toShip: 0, awaitingPayment: 1, reviewsToModerate: 4 },
  recentOrders: [
    {
      _id: 'o1',
      orderNumber: 'WS-260930-0007',
      createdAt: '2026-09-30T08:00:00.000Z',
      orderStatus: 'pending',
      paymentStatus: 'pending',
      paymentMethod: 'cod',
      total: 209700,
      customer: { name: 'Rahul Mehta', email: 'rahul@example.com' },
    },
  ],
  customers: { total: 40, newLast30Days: 6 },
  ...overrides,
})
