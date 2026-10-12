import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { adminActivityApi } from '../../api/endpoints'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput } from '../components/fields'
import PageHeader from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'

/** Record types as they read in the filter. */
const TYPE_LABELS = {
  product: 'Products',
  variant: 'Variants',
  category: 'Categories',
  collection: 'Collections',
  material: 'Materials',
  color: 'Colours',
  lugWidth: 'Lug widths',
  watchBrand: 'Watch brands',
  watchSeries: 'Watch series',
  watchModel: 'Watch models',
  watchSize: 'Watch sizes',
  compatibilityMapping: 'Compatibility',
  coupon: 'Coupons',
  promotion: 'Promotions',
  bundle: 'Sets',
  order: 'Orders',
  inventory: 'Stock',
  review: 'Reviews',
  user: 'Accounts',
  page: 'Pages',
  blogPost: 'Blog',
  faq: 'FAQ',
  settings: 'Store settings',
  upload: 'Uploads',
  account: 'Own account',
  galleryPhoto: 'Gallery',
  supportRequest: 'Support',
  subscriber: 'Newsletter',
  export: 'CSV downloads',
}

/** Where a log entry's record can be opened in the admin panel. */
const linkFor = (entry) => {
  if (!entry.entityId) return null
  const id = entry.entityId
  return {
    order: `/admin/orders/${id}`,
    supportRequest: `/admin/support/${id}`,
    product: `/admin/products/${id}`,
    user: `/admin/customers/${id}`,
    coupon: '/admin/coupons',
    review: '/admin/reviews?status=all',
    promotion: '/admin/promotions',
    bundle: '/admin/sets',
    page: '/admin/pages',
    blogPost: '/admin/blog',
    faq: '/admin/faq',
    settings: '/admin/settings',
  }[entry.entityType]
}

export default function ActivityPage() {
  useDocumentTitle('Activity log · Admin')
  const list = useListParams()
  const params = {
    entityType: list.get('type'),
    search: list.get('search'),
    from: list.get('from'),
    to: list.get('to'),
    page: list.page,
    limit: 20,
  }
  const activity = useQuery({
    queryKey: ['admin', 'activity', params],
    queryFn: () => adminActivityApi.list(params),
    placeholderData: keepPreviousData,
  })

  const types = activity.data?.meta.entityTypes ?? Object.keys(TYPE_LABELS)

  const columns = [
    {
      key: 'when',
      header: 'When',
      render: (entry) => <span className="whitespace-nowrap text-muted">{formatDateTime(entry.createdAt)}</span>,
    },
    {
      key: 'who',
      header: 'Who',
      render: (entry) => (
        <>
          <span className="block font-medium">{entry.actorName}</span>
          <span className="block text-xs text-muted">{entry.actorEmail}</span>
        </>
      ),
    },
    {
      key: 'what',
      header: 'What',
      render: (entry) => {
        const to = linkFor(entry)
        return (
          <>
            {to ? (
              <Link to={to} className="hover:underline">
                {entry.summary}
              </Link>
            ) : (
              <span>{entry.summary}</span>
            )}
            {entry.details?.fields?.length ? (
              <span className="block text-xs text-muted">Changed: {entry.details.fields.join(', ')}</span>
            ) : null}
          </>
        )
      },
    },
    {
      key: 'type',
      header: 'Area',
      render: (entry) => <span className="whitespace-nowrap text-xs text-muted">{TYPE_LABELS[entry.entityType] ?? entry.entityType}</span>,
    },
  ]

  return (
    <div>
      <PageHeader title="Activity log" description="Every change made in the admin panel: who made it, what changed and when." />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search activity" placeholder="Order number, SKU, coupon…" />
        <FilterSelect
          label="Area"
          value={params.entityType}
          onChange={(value) => list.setFilter('type', value)}
          options={types.map((type) => ({ value: type, label: TYPE_LABELS[type] ?? type }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">From</span>
          <input
            type="date"
            value={params.from}
            max={params.to || undefined}
            onChange={(event) => list.setFilter('from', event.target.value)}
            className="h-10 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">To</span>
          <input
            type="date"
            value={params.to}
            min={params.from || undefined}
            onChange={(event) => list.setFilter('to', event.target.value)}
            className="h-10 rounded-full border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none"
          />
        </label>
      </div>

      <DataTable
        caption="Activity"
        columns={columns}
        rows={activity.data?.data}
        isLoading={activity.isLoading}
        error={activity.error}
        onRetry={activity.refetch}
        meta={activity.data?.meta}
        onPageChange={list.setPage}
        empty={{
          title: params.search || params.entityType || params.from || params.to ? 'Nothing matches' : 'No activity yet',
          text: 'Changes made in the admin panel appear here.',
        }}
      />
    </div>
  )
}
