import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'

import { adminApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice, pluralize } from '../../utils/format'
import { PAYMENT_METHOD } from '../../utils/orders'
import BarChart from '../components/BarChart'
import PageHeader, { Panel } from '../components/PageHeader'
import StatCard from '../components/StatCard'
import { formatCompactPrice, formatDay, shiftDay, todayInIndia } from '../format'

/** Preset periods, as [from, to] Indian calendar days. */
const presets = (today) => {
  const monthStart = `${today.slice(0, 8)}01`
  const lastMonthEnd = shiftDay(monthStart, -1)
  return [
    { key: '7d', label: 'Last 7 days', range: [shiftDay(today, -6), today] },
    { key: '30d', label: 'Last 30 days', range: [shiftDay(today, -29), today] },
    { key: 'month', label: 'This month', range: [monthStart, today] },
    { key: 'lastMonth', label: 'Last month', range: [`${lastMonthEnd.slice(0, 8)}01`, lastMonthEnd] },
    { key: '90d', label: 'Last 90 days', range: [shiftDay(today, -89), today] },
  ]
}

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function PeriodPicker({ from, to, today, onChange }) {
  const [draft, setDraft] = useState({ from, to })
  const [error, setError] = useState('')

  const apply = (event) => {
    event.preventDefault()
    if (!draft.from || !draft.to) return setError('Choose both dates')
    if (draft.from > draft.to) return setError('The start date must be on or before the end date')
    setError('')
    onChange(draft.from, draft.to)
  }

  return (
    <Panel>
      <div className="flex flex-wrap gap-2">
        {presets(today).map((preset) => {
          const active = preset.range[0] === from && preset.range[1] === to
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setDraft({ from: preset.range[0], to: preset.range[1] })
                setError('')
                onChange(...preset.range)
              }}
              className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
                active ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
              }`}
            >
              {preset.label}
            </button>
          )
        })}
      </div>

      <form onSubmit={apply} noValidate className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block font-medium">From</span>
          <input
            type="date"
            value={draft.from}
            max={today}
            onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            className="mt-1 h-10 rounded-lg border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
        </label>
        <label className="text-sm">
          <span className="block font-medium">To</span>
          <input
            type="date"
            value={draft.to}
            max={today}
            onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            className="mt-1 h-10 rounded-lg border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
        </label>
        <Button type="submit" size="sm" variant="outline" className="h-10">
          Show
        </Button>
        {error ? (
          <p role="alert" className="w-full text-sm text-sale">
            {error}
          </p>
        ) : null}
      </form>
    </Panel>
  )
}

function PaymentSplit({ rows, revenue }) {
  if (rows.length === 0) return <p className="text-sm text-muted">No sales in this period.</p>

  return (
    <ul className="space-y-4">
      {rows.map((row) => {
        const share = revenue ? Math.round((row.revenue / revenue) * 100) : 0
        return (
          <li key={row.method}>
            <div className="flex justify-between gap-3 text-sm">
              <span className="font-medium">{PAYMENT_METHOD[row.method]}</span>
              <span>
                {formatPrice(row.revenue)} <span className="text-muted">· {share}%</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sand" aria-hidden="true">
              <div className="h-full rounded-full bg-forest" style={{ width: `${share}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">{pluralize(row.orders, 'order')}</p>
          </li>
        )
      })}
    </ul>
  )
}

export default function ReportsPage() {
  useDocumentTitle('Reports · Admin')
  const toast = useToast()
  const today = todayInIndia()
  const [params, setParams] = useSearchParams()
  const from = params.get('from') || shiftDay(today, -29)
  const to = params.get('to') || today
  const [downloading, setDownloading] = useState(false)

  const report = useQuery({
    queryKey: ['admin', 'salesReport', from, to],
    queryFn: () => adminApi.salesReport({ from, to }).then((envelope) => envelope.data),
    placeholderData: keepPreviousData,
  })

  const setRange = (nextFrom, nextTo) => setParams({ from: nextFrom, to: nextTo }, { replace: true })

  const download = async () => {
    setDownloading(true)
    try {
      saveBlob(await adminApi.salesCsv({ from, to }), `sales-${from}-to-${to}.csv`)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setDownloading(false)
    }
  }

  const data = report.data

  return (
    <div>
      <PageHeader
        title="Sales reports"
        description={`${formatDay(from)} – ${formatDay(to)} · Indian time`}
        actions={
          <Button variant="outline" size="sm" onClick={download} loading={downloading}>
            <Icon name="archive" className="size-4" />
            Download CSV
          </Button>
        }
      />

      <PeriodPicker key={`${from}-${to}`} from={from} to={to} today={today} onChange={setRange} />

      {report.isError ? (
        <div className="mt-6">
          <ErrorState error={report.error} onRetry={report.refetch} />
        </div>
      ) : !data ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="h-32" />
          ))}
        </div>
      ) : (
        <div className={`mt-6 space-y-6 transition-opacity ${report.isFetching ? 'opacity-60' : ''}`}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Revenue" value={formatPrice(data.summary.revenue)} hint="After discounts, with delivery" />
            <StatCard label="Orders" value={data.summary.orders} hint={`${pluralize(data.summary.units, 'strap')} sold`} />
            <StatCard label="Average order" value={formatPrice(data.summary.averageOrderValue)} />
            <StatCard
              label="Discounts given"
              value={formatPrice(data.summary.discounts)}
              hint={`${pluralize(data.summary.couponOrders, 'order')} used a coupon`}
            />
          </div>

          <Panel title="Revenue per day">
            <BarChart
              label={`Revenue per day from ${from} to ${to}`}
              data={data.byDay.map((day) => ({ date: day.date, value: day.revenue, detail: pluralize(day.orders, 'order') }))}
              formatValue={formatCompactPrice}
            />
          </Panel>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Panel title="How customers paid">
              <PaymentSplit rows={data.byPaymentMethod} revenue={data.summary.revenue} />
            </Panel>

            <Panel title="Best sellers">
              {data.topProducts.length === 0 ? (
                <p className="text-sm text-muted">No sales in this period.</p>
              ) : (
                <div className="-mx-5 overflow-x-auto sm:-mx-6">
                  <table className="w-full min-w-[28rem] text-sm">
                    <caption className="sr-only">Best-selling products</caption>
                    <thead>
                      <tr className="border-y border-line text-left text-xs uppercase tracking-wide text-muted">
                        <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">Product</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Units</th>
                        <th scope="col" className="px-5 py-2.5 text-right font-semibold sm:px-6">Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.topProducts.map((product) => (
                        <tr key={product.productId}>
                          <td className="px-5 py-2.5 sm:px-6">{product.name}</td>
                          <td className="px-3 py-2.5 text-right">{product.units}</td>
                          <td className="px-5 py-2.5 text-right font-medium sm:px-6">{formatPrice(product.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>

          <Panel title="Not counted in revenue">
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted">Cancelled orders</dt>
                <dd className="mt-1 text-lg font-semibold">{data.summary.cancelledOrders}</dd>
              </div>
              <div>
                <dt className="text-muted">Returned orders</dt>
                <dd className="mt-1 text-lg font-semibold">{data.summary.returnedOrders}</dd>
              </div>
              <div>
                <dt className="text-muted">Refunded</dt>
                <dd className="mt-1 text-lg font-semibold">{formatPrice(data.summary.refunded)}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted">
              Delivery charges collected: {formatPrice(data.summary.shipping)} · Sales before discounts:{' '}
              {formatPrice(data.summary.grossSales)}
            </p>
          </Panel>
        </div>
      )}
    </div>
  )
}
