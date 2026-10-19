import { Link, useSearchParams } from 'react-router-dom'

import Pagination from '../../../components/common/Pagination'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useOrders } from '../../../hooks/useOrders'
import { formatPrice, pluralize } from '../../../utils/format'
import { ORDER_STATUS, PAYMENT_STATUS, formatDate } from '../../../utils/orders'
import { thumbnail } from '../../../utils/images'

/** "Chevron Sailcloth ×2, Brushed Suede": one name per product. */
const previewNames = (preview) => {
  const counts = new Map()
  for (const item of preview) counts.set(item.productName, (counts.get(item.productName) || 0) + 1)
  return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)).join(', ')
}

function OrderRow({ order }) {
  const status = ORDER_STATUS[order.orderStatus]
  const awaitingPayment = order.paymentMethod === 'mock' && order.orderStatus === 'pending' && order.paymentStatus !== 'paid'

  return (
    <li>
      <Link
        to={`/account/orders/${order._id}`}
        className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 transition hover:border-ink sm:flex-row sm:items-center"
      >
        <div className="flex shrink-0 -space-x-3 sm:w-[6.25rem]">
          {order.preview.map((item, index) => (
            <span
              key={`${item.productName}-${index}`}
              className="size-14 overflow-hidden rounded-lg border-2 border-surface bg-sand ring-1 ring-line"
            >
              {item.image ? <img src={thumbnail(item.image)} alt="" className="size-full object-cover" /> : null}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{order.orderNumber}</p>
            <Badge tone={status.tone}>{status.label}</Badge>
            {awaitingPayment ? <Badge tone="sale">{PAYMENT_STATUS[order.paymentStatus]}</Badge> : null}
          </div>
          <p className="mt-1 truncate text-sm text-muted">
            {formatDate(order.createdAt)} · {pluralize(order.itemCount, 'item')} ·{' '}
            {previewNames(order.preview)}
          </p>
        </div>

        <p className="shrink-0 font-medium sm:text-right">{formatPrice(order.total)}</p>
      </Link>
    </li>
  )
}

export default function OrdersPage() {
  useDocumentTitle('My orders')
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page')) || 1
  const { data, isLoading, isError, error, refetch } = useOrders(page)

  return (
    <div>
      <h2 className="text-2xl">My orders</h2>

      <div className="mt-6">
        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-24 w-full" />
            ))}
          </div>
        ) : data.data.length === 0 ? (
          <EmptyState
            title="No orders yet"
            text="When you place an order, you can track it here."
            action={<Button to="/find-my-strap">Find a strap for your watch</Button>}
          />
        ) : (
          <>
            <ul className="space-y-4">
              {data.data.map((order) => (
                <OrderRow key={order._id} order={order} />
              ))}
            </ul>
            <Pagination
              page={page}
              totalPages={data.meta.totalPages}
              onChange={(next) => setParams(next > 1 ? { page: String(next) } : {})}
            />
          </>
        )}
      </div>
    </div>
  )
}
