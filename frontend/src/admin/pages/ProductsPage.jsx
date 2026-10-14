import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { adminCatalogApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button } from '../../components/common/ui'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput } from '../components/fields'
import PageHeader, { StatusPill } from '../components/PageHeader'
import { useCatalogList } from '../hooks/useCatalogLists'
import { useListParams } from '../hooks/useListParams'
import { thumbnail } from '../../utils/images'

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'best_selling', label: 'Best selling' },
]

const COLUMNS = [
  {
    key: 'name',
    header: 'Product',
    render: (product) => (
      <span className="flex items-center gap-3">
        <span className="size-11 shrink-0 overflow-hidden rounded-md bg-sand">
          {product.image ? <img src={thumbnail(product.image)} alt="" className="size-full object-cover" /> : null}
        </span>
        <span className="min-w-0">
          <Link to={`/admin/products/${product._id}`} className="font-medium hover:underline">
            {product.name}
          </Link>
          <span className="block truncate text-xs text-muted">{product.slug}</span>
        </span>
      </span>
    ),
  },
  {
    key: 'fromPrice',
    header: 'Price',
    render: (product) => (product.fromPrice === null ? <span className="text-muted">—</span> : `From ${formatPrice(product.fromPrice)}`),
  },
  {
    key: 'variantCount',
    header: 'Variants',
    align: 'right',
    render: (product) =>
      product.variantCount === 0 ? <span className="text-sale">None yet</span> : product.variantCount,
  },
  {
    key: 'stock',
    header: 'Stock',
    render: (product) =>
      product.variantCount === 0 ? '—' : product.inStock ? 'In stock' : <span className="text-sale">Sold out</span>,
  },
  {
    key: 'flags',
    header: 'Shown as',
    render: (product) => (
      <span className="flex flex-wrap gap-1">
        {product.isFeatured ? <Badge tone="info">Featured</Badge> : null}
        {product.isNewArrival ? <Badge tone="new">New</Badge> : null}
        {product.onSale ? <Badge tone="sale">Sale</Badge> : null}
        {product.isBestSeller ? <Badge tone="muted">Best seller</Badge> : null}
      </span>
    ),
  },
  { key: 'isActive', header: 'Status', render: (product) => <StatusPill active={product.isActive} /> },
]

export default function ProductsPage() {
  useDocumentTitle('Products · Admin')
  const navigate = useNavigate()
  const list = useListParams()
  const categories = useCatalogList('categories')

  const params = {
    search: list.get('search'),
    category: list.get('category'),
    sort: list.get('sort') || (list.get('search') ? undefined : 'newest'),
    page: list.page,
    limit: 20,
  }

  const products = useQuery({
    queryKey: ['admin', 'products', params],
    queryFn: () => adminCatalogApi.products(params),
    placeholderData: keepPreviousData,
  })

  return (
    <div>
      <PageHeader
        title="Products"
        description="Every strap in the catalogue, including inactive ones and drafts without variants."
        actions={
          <Button to="/admin/products/new" size="sm">
            <Icon name="plus" className="size-4" />
            New product
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          value={params.search}
          onChange={(value) => list.setFilter('search', value)}
          label="Search products"
          placeholder="Name, SKU, material or colour"
        />
        <FilterSelect
          label="Category"
          value={params.category}
          onChange={(value) => list.setFilter('category', value)}
          // The listing filters by active categories only.
          options={(categories.data || [])
            .filter((category) => category.isActive)
            .map((category) => ({ value: category.slug, label: category.name }))}
        />
        <FilterSelect
          label="Sort"
          value={list.get('sort')}
          onChange={(value) => list.setFilter('sort', value)}
          options={SORTS.slice(1)}
          allLabel={params.search ? 'Best match' : SORTS[0].label}
        />
      </div>

      <DataTable
        caption="Products"
        columns={COLUMNS}
        rows={products.data?.data}
        isLoading={products.isLoading}
        error={products.error}
        onRetry={products.refetch}
        meta={products.data?.meta}
        onPageChange={list.setPage}
        onRowClick={(product) => navigate(`/admin/products/${product._id}`)}
        empty={{
          title: params.search || params.category ? 'No products match' : 'No products yet',
          text: params.search || params.category ? 'Try another search or category.' : 'Add your first strap to start selling.',
          action: <Button to="/admin/products/new">New product</Button>,
        }}
      />
    </div>
  )
}
