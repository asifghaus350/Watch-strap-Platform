import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { stockAlertApi } from '../../api/endpoints'
import { useToast } from '../../context/ToastContext'
import { formatDate } from '../../utils/orders'
import { Badge, ErrorState } from '../common/ui'

/** In the Wishlist: the sold-out straps the customer asked to hear about. Hidden when there are none; shows the error when they cannot be loaded. */
export default function MyStockAlerts() {
  const toast = useToast()
  const alerts = useQuery({ queryKey: ['stockAlerts'], queryFn: () => stockAlertApi.mine().then((envelope) => envelope.data) })
  if (alerts.isError) {
    return (
      <section aria-labelledby="stock-alerts" className="mt-12">
        <h2 id="stock-alerts" className="text-xl">
          Back-in-stock alerts
        </h2>
        <div className="mt-4">
          <ErrorState error={alerts.error} onRetry={alerts.refetch} />
        </div>
      </section>
    )
  }
  if (!alerts.data?.length) return null

  const cancel = async (alert) => {
    try {
      await stockAlertApi.cancel(alert._id)
      alerts.refetch()
      toast.show('Alert removed')
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <section aria-labelledby="stock-alerts" className="mt-12">
      <h2 id="stock-alerts" className="text-xl">
        Back-in-stock alerts
      </h2>
      <ul className="mt-4 divide-y divide-line rounded-card border border-line bg-surface">
        {alerts.data.map((alert) => (
          <li key={alert._id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div className="min-w-0">
              <Link to={`/products/${alert.product.slug}?variant=${alert.variant._id}`} className="font-medium hover:underline">
                {alert.variant.name}
              </Link>
              <p className="text-xs text-muted">
                {alert.status === 'sent'
                  ? `Emailed ${formatDate(alert.notifiedAt)}`
                  : `Waiting since ${formatDate(alert.createdAt)} · ${alert.email}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {alert.status === 'sent' || alert.variant.inStock ? (
                <Badge tone="new">Back in stock</Badge>
              ) : (
                <Badge tone="muted">Sold out</Badge>
              )}
              {alert.status === 'waiting' ? (
                <button
                  type="button"
                  onClick={() => cancel(alert)}
                  className="text-xs font-medium text-ink-soft underline underline-offset-2 hover:text-ink"
                >
                  Stop waiting <span className="sr-only">for {alert.variant.name}</span>
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
