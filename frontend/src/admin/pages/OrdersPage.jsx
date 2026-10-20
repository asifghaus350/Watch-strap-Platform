import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { orderApi } from '../../api/endpoints'
import { Badge } from '../../components/common/ui'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { accountContact, formatPrice } from '../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput } from '../components/fields'
import PageHeader from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'

const TABS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned']

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'total_desc', label: 'Highest total' },
  { value: 'total_asc', label: 'Lowest total' },
]

const COLUMNS = [
  {
    key: 'orderNumber',
    header: 'Order',
    render: (order) => (
      <>
        {/* A real link, so the order also opens from the keyboard. */}
        <Link to={`/admin/orders/${order._id}`} className="whitespace-nowrap font-medium hover:underline">
          {order.orderNumber}
        </Link>
        <span className="block text-xs text-muted">{formatDateTime(order.createdAt)}</span>
      </>
    ),
  },
  {
    key: 'customer',
    header: 'Customer',
    render: (order) => (
      <>
        <span className="block">
          {order.customer?.name ?? '—'}
          {order.customer?.isGuest ? <span className="ml-1.5 text-xs text-muted">(guest)</span> : null}
        </span>
        <span className="block text-xs text-muted">{accountContact(order.customer)}</span>
      </>
    ),
  },
  { key: 'itemCount', header: 'Items', align: 'right' },
  {
    key: 'payment',
    header: 'Payment',
    render: (order) => (
      <>
        <span className="block">{PAYMENT_METHOD[order.paymentMethod]}</span>
        <span
          className={`block text-xs ${
            order.paymentStatus === 'paid' ? 'text-forest' : order.paymentStatus === 'failed' ? 'text-sale' : 'text-muted'
          }`}
        >
          {PAYMENT_STATUS[order.paymentStatus]}
        </span>
      </>
    ),
  },
  {
    key: 'orderStatus',
    header: 'Status',
    render: (order) => <Badge tone={ORDER_STATUS[order.orderStatus].tone}>{ORDER_STATUS[order.orderStatus].label}</Badge>,
  },
  { key: 'total', header: 'Total', align: 'right', render: (order) => <span className="font-medium">{formatPrice(order.total)}</span> },
]

function StatusTabs({ active, counts, onChange }) {
  const all = counts ? Object.values(counts).reduce((sum, count) => sum + count, 0) : null
  const tabs = [{ value: '', label: 'All', count: all }, ...TABS.map((status) => ({
    value: status,
    label: ORDER_STATUS[status].label,
    count: counts?.[status] ?? null,
  }))]

  return (
    <div role="tablist" aria-label="Order status" className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {tabs.map((tab) => {
        const selected = active === tab.value
        return (
          <button
            key={tab.value || 'all'}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.value)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition ${
              selected ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-sand'
            }`}
          >
            {tab.label}{' '}
            {tab.count !== null ? (
              <span className={`rounded-full px-1.5 text-xs ${selected ? 'bg-paper/20' : 'bg-sand'}`}>{tab.count}</span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export default function OrdersPage() {
  useDocumentTitle('Orders · Admin')
  const navigate = useNavigate()
  const list = useListParams()

  const params = {
    status: list.get('status'),
    paymentMethod: list.get('paymentMethod'),
    paymentStatus: list.get('paymentStatus'),
    search: list.get('search'),
    from: list.get('from'),
    to: list.get('to'),
    sort: list.get('sort') || 'newest',
    page: list.page,
    limit: 20,
  }

  const orders = useQuery({
    queryKey: ['admin', 'orders', params],
    queryFn: () => orderApi.list(params),
    placeholderData: keepPreviousData,
  })

  const filtered = params.search || params.paymentMethod || params.paymentStatus || params.from || params.to

  return (
    <div>
      <PageHeader title="Orders" description="Confirm, pack and ship orders, or cancel and return them." />

      <StatusTabs active={params.status} counts={orders.data?.meta.statusCounts} onChange={(status) => list.setFilter('status', status)} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          value={params.search}
          onChange={(value) => list.setFilter('search', value)}
          label="Search orders"
          placeholder="Order number, name, email or mobile"
        />
        <FilterSelect
          label="Payment"
          value={params.paymentMethod}
          onChange={(value) => list.setFilter('paymentMethod', value)}
          options={Object.entries(PAYMENT_METHOD).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          label="Paid?"
          value={params.paymentStatus}
          onChange={(value) => list.setFilter('paymentStatus', value)}
          options={Object.entries(PAYMENT_STATUS).map(([value, label]) => ({ value, label }))}
        />
        {/* The two dates stay together when the filters wrap. */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Placed from</span>
            <input
              type="date"
              value={params.from}
              onChange={(event) => list.setFilter('from', event.target.value)}
              className="h-10 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">to</span>
            <input
              type="date"
              value={params.to}
              onChange={(event) => list.setFilter('to', event.target.value)}
              className="h-10 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
            />
          </label>
        </div>
        <FilterSelect
          label="Sort"
          value={params.sort === 'newest' ? '' : params.sort}
          onChange={(value) => list.setFilter('sort', value)}
          options={SORT_OPTIONS.slice(1)}
          allLabel={SORT_OPTIONS[0].label}
        />
      </div>

      <DataTable
        caption="Orders"
        columns={COLUMNS}
        rows={orders.data?.data}
        isLoading={orders.isLoading}
        error={orders.error}
        onRetry={orders.refetch}
        meta={orders.data?.meta}
        onPageChange={list.setPage}
        onRowClick={(order) => navigate(`/admin/orders/${order._id}`)}
        empty={{
          title: filtered || params.status ? 'No orders match these filters' : 'No orders yet',
          text: filtered || params.status ? 'Try another status, or clear the search and filters.' : 'New orders will appear here.',
        }}
      />
    </div>
  )
}
