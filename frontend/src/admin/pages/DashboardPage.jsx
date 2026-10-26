import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { adminApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice, pluralize } from '../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, formatDateTime } from '../../utils/orders'
import BarChart from '../components/BarChart'
import PageHeader, { Panel } from '../components/PageHeader'
import StatCard from '../components/StatCard'
import { formatCompactPrice } from '../format'
import { thumbnail } from '../../utils/images'

function ActionRow({ count, label, to }) {
  return (
    <li>
      <Link to={to} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition hover:bg-paper">
        <span className="text-sm">{label}</span>
        <span className="flex items-center gap-2">
          <span
            className={`min-w-8 rounded-full px-2 py-0.5 text-center text-sm font-semibold ${
              count ? 'bg-accent text-white' : 'bg-sand text-muted'
            }`}
          >
            {count}
          </span>
          <Icon name="chevronRight" className="size-4 text-muted" />
        </span>
      </Link>
    </li>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-32" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard · Admin')
  const { user } = useAuth()
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminApi.dashboard().then((envelope) => envelope.data),
    refetchOnWindowFocus: true,
  })

  const header = (
    <PageHeader
      title={`Welcome, ${user.name.split(' ')[0]}`}
      description="How the store is doing, and what needs you today."
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => refetch()} loading={isFetching && !isLoading}>
            Refresh
          </Button>
          {user.role === 'admin' ? (
            <Button to="/admin/reports" size="sm">
              Sales reports
            </Button>
          ) : null}
        </>
      }
    />
  )

  if (isError) {
    return (
      <div>
        {header}
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div>
        {header}
        <DashboardSkeleton />
      </div>
    )
  }

  const { sales, revenueByDay, needsAction, lowStock, topProducts, recentOrders, customers } = data
  const last30 = sales.last30Days

  return (
    <div>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today"
          icon="cash"
          value={formatPrice(sales.today.revenue)}
          hint={pluralize(sales.today.orders, 'order')}
        />
        <StatCard
          label="Revenue, last 30 days"
          icon="chart"
          value={formatPrice(last30.revenue)}
          change={last30.revenueChange}
          changeSuffix="vs previous 30 days"
        />
        <StatCard
          label="Orders, last 30 days"
          icon="box"
          value={last30.orders}
          change={last30.ordersChange}
          changeSuffix="vs previous 30 days"
        />
        <StatCard
          label="Average order, last 30 days"
          icon="bag"
          value={formatPrice(last30.averageOrderValue)}
          hint={`${customers.newLast30Days} new of ${pluralize(customers.total, 'customer')}`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel title="Revenue, last 30 days">
          <BarChart
            label="Revenue per day for the last 30 days"
            data={revenueByDay.map((day) => ({
              date: day.date,
              value: day.revenue,
              detail: pluralize(day.orders, 'order'),
            }))}
            formatValue={formatCompactPrice}
          />
          <p className="mt-3 text-xs text-muted">
            Counts cash-on-delivery orders when placed and online orders once paid. Cancelled and returned orders are left out, and refunds for partial returns are taken off.
          </p>
        </Panel>

        <Panel title="Needs your attention">
          <ul className="-mx-3 space-y-0.5">
            <ActionRow count={needsAction.toConfirm} label="COD orders to confirm" to="/admin/orders?status=pending&paymentMethod=cod" />
            <ActionRow count={needsAction.toPack} label="Confirmed orders to pack" to="/admin/orders?status=confirmed" />
            <ActionRow count={needsAction.toShip} label="Packed orders to ship" to="/admin/orders?status=processing" />
            <ActionRow count={needsAction.awaitingPayment} label="Online orders awaiting payment" to="/admin/orders?status=pending&paymentMethod=mock" />
            <ActionRow count={lowStock.count} label="Variants low on stock" to="/admin/inventory?lowStock=true" />
            <ActionRow count={needsAction.reviewsToModerate ?? 0} label="Reviews to moderate" to="/admin/reviews" />
            <ActionRow count={needsAction.photosToModerate ?? 0} label="Gallery photos to approve" to="/admin/gallery" />
            <ActionRow count={needsAction.supportWaiting ?? 0} label="Support requests waiting for a reply" to="/admin/support" />
            <ActionRow count={needsAction.returnsToDecide ?? 0} label="Return requests to decide" to="/admin/returns?status=requested" />
            <ActionRow count={needsAction.returnsToReceive ?? 0} label="Approved returns to receive" to="/admin/returns?status=approved" />
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Best sellers, last 30 days">
          {topProducts.length === 0 ? (
            <p className="text-sm text-muted">No sales in the last 30 days yet.</p>
          ) : (
            <ol className="space-y-3">
              {topProducts.map((product, index) => (
                <li key={product.productId} className="flex items-center gap-3">
                  <span className="w-5 text-sm font-semibold text-muted">{index + 1}</span>
                  <span className="size-10 shrink-0 overflow-hidden rounded-md bg-sand">
                    {product.image ? <img src={thumbnail(product.image)} alt="" className="size-full object-cover" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{product.name}</span>
                    <span className="text-xs text-muted">{pluralize(product.units, 'unit')} sold</span>
                  </span>
                  <span className="text-sm font-medium">{formatPrice(product.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel
          title="Low stock"
          actions={
            <Link to="/admin/inventory?lowStock=true" className="text-sm font-medium underline underline-offset-2">
              View all {lowStock.count}
            </Link>
          }
        >
          {lowStock.items.length === 0 ? (
            <p className="text-sm text-muted">Every variant is above its low-stock level.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lowStock.items.map((item) => (
                <li key={item.variantId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{item.productName}</span>
                    <span className="text-xs text-muted">SKU {item.sku}</span>
                  </span>
                  <span className={`text-sm font-semibold ${item.stock === 0 ? 'text-sale' : 'text-cognac-dark'}`}>
                    {item.stock === 0 ? 'Out of stock' : `${item.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="Recent orders"
        actions={
          <Link to="/admin/orders" className="text-sm font-medium underline underline-offset-2">
            All orders
          </Link>
        }
      >
        {recentOrders.length === 0 ? (
          <p className="text-sm text-muted">No orders yet.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">Recent orders</caption>
              <thead>
                <tr className="border-y border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">Order</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Customer</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Payment</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-semibold sm:px-6">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentOrders.map((order) => (
                  <tr key={order._id}>
                    <td className="px-5 py-3 sm:px-6">
                      <Link to={`/admin/orders/${order._id}`} className="whitespace-nowrap font-medium hover:underline">
                        {order.orderNumber}
                      </Link>
                      <span className="block text-xs text-muted">{formatDateTime(order.createdAt)}</span>
                    </td>
                    <td className="px-3 py-3">{order.customer?.name ?? '—'}</td>
                    <td className="px-3 py-3">
                      <Badge tone={ORDER_STATUS[order.orderStatus].tone}>{ORDER_STATUS[order.orderStatus].label}</Badge>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      {PAYMENT_METHOD[order.paymentMethod]}
                      <span className="block text-xs capitalize text-muted">{order.paymentStatus}</span>
                    </td>
                    <td className="px-5 py-3 text-right font-medium sm:px-6">{formatPrice(order.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
