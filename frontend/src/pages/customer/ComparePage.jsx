import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { productApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import RatingStars from '../../components/product/RatingStars'
import { MAX_COMPARE, useCompare } from '../../hooks/useCompare'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { sizeOf } from '../../utils/variants'
import { productPhoto, thumbnail } from '../../utils/images'

/** Distinct, non-empty values in their first order. */
const distinct = (values) => [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ''))]
const list = (values) => (values.length ? values.join(', ') : '—')
const range = (values, unit = '') => {
  const numbers = values.filter((value) => typeof value === 'number')
  if (!numbers.length) return '—'
  const [low, high] = [Math.min(...numbers), Math.max(...numbers)]
  return low === high ? `${low}${unit}` : `${low}–${high}${unit}`
}

/** One row per fact, read from a product and its active variants. */
const ROWS = [
  [
    'Price',
    (product, variants) => {
      const prices = variants.map((variant) => variant.price)
      if (!prices.length) return '—'
      const [low, high] = [Math.min(...prices), Math.max(...prices)]
      return low === high ? formatPrice(low) : `${formatPrice(low)} – ${formatPrice(high)}`
    },
  ],
  [
    'Rating',
    (product) => (product.ratingCount ? <RatingStars value={product.ratingAvg} count={product.ratingCount} /> : 'No reviews yet'),
  ],
  [
    'Strap type',
    (product) =>
      list(
        distinct(
          (product.categoryIds || []).filter((category) => category.type === 'strapType').map((category) => category.name),
        ),
      ),
  ],
  ['Material', (product, variants) => list(distinct(variants.map((variant) => variant.materialId?.name)))],
  ['Colours', (product, variants) => list(distinct(variants.map((variant) => variant.colorId?.name)))],
  ['Sizes', (product, variants) => list(distinct(variants.map(sizeOf)))],
  [
    'Fitting',
    (product, variants) =>
      list(
        distinct(
          variants.map((variant) => (variant.fitting === 'proprietary' ? 'Brand-specific connector' : 'Standard spring bars')),
        ),
      ),
  ],
  ['Strap length', (product, variants) => list(distinct(variants.map((variant) => variant.strapLength)))],
  [
    'Fits wrists',
    (product, variants) => {
      const min = variants.map((variant) => variant.wristSizeMin).filter(Boolean)
      const max = variants.map((variant) => variant.wristSizeMax).filter(Boolean)
      return min.length && max.length ? `${Math.min(...min)}–${Math.max(...max)} mm` : '—'
    },
  ],
  ['Closure', (product, variants) => list(distinct(variants.map((variant) => variant.closureType)))],
  [
    'Thickness',
    (product, variants) =>
      range(
        variants.map((variant) => variant.thickness),
        ' mm',
      ),
  ],
  [
    'In stock',
    (product, variants) => {
      const inStock = variants.filter((variant) => variant.stock > 0).length
      return inStock ? `${inStock} of ${variants.length} options` : 'Sold out'
    },
  ],
  ['Warranty', (product) => product.warranty || '—'],
]

export default function ComparePage() {
  useDocumentTitle('Compare straps')
  const { items, remove, clear } = useCompare()
  const results = useQueries({
    queries: items.map((item) => ({
      queryKey: ['product', item.slug],
      queryFn: () => productApi.bySlug(item.slug).then((envelope) => envelope.data),
      retry: false,
    })),
  })

  if (!items.length) {
    return (
      <div className="container-page py-10">
        <h1 className="mb-6 text-3xl sm:text-4xl">Compare straps</h1>
        <EmptyState
          title="Nothing to compare yet"
          text={`Tap "Compare" on up to ${MAX_COMPARE} straps in the shop to see them side by side.`}
          action={<Button to="/shop">Browse straps</Button>}
        />
      </div>
    )
  }

  const failed = results.find((result) => result.isError && result.error?.status !== 404)
  // A strap that no longer exists drops out of the list.
  const columns = items
    .map((item, index) => ({ item, result: results[index] }))
    .filter(({ result }) => !(result.isError && result.error?.status === 404))

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl">Compare straps</h1>
          <p className="mt-2 text-ink-soft">
            Up to {MAX_COMPARE} straps side by side. Prices and stock are for every colour and size.
          </p>
        </div>
        <Button variant="ghost" onClick={clear}>
          Clear all
        </Button>
      </div>

      {failed ? (
        <div className="mt-8">
          <ErrorState error={failed.error} onRetry={failed.refetch} />
        </div>
      ) : (
        <>
          {columns.length > 1 ? (
            <p className="mt-6 text-xs text-muted sm:hidden">Swipe the table sideways to see every strap.</p>
          ) : null}
          <div className="relative mt-3 overflow-x-auto rounded-card border border-line bg-surface sm:mt-8">
            <table className="w-full min-w-[40rem] table-fixed text-sm">
              <caption className="sr-only">Straps compared</caption>
              <colgroup>
                <col className="w-32 sm:w-40" />
                {columns.map(({ item }) => (
                  <col key={item._id} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-line align-top">
                  <td className="p-4" />
                  {columns.map(({ item, result }) => (
                    <th key={item._id} scope="col" className="p-4 text-left font-normal">
                      {result.data ? (
                        <>
                          <Link to={`/products/${result.data.slug}`} className="block">
                            {productPhoto(result.data) ? (
                              <img
                                src={thumbnail(productPhoto(result.data))}
                                alt=""
                                className="aspect-square w-full rounded-lg bg-sand object-cover"
                              />
                            ) : (
                              <span className="block aspect-square w-full rounded-lg bg-sand" />
                            )}
                            <span className="mt-3 block font-medium text-ink hover:underline">{result.data.name}</span>
                          </Link>
                        </>
                      ) : (
                        <Skeleton className="aspect-square w-full" />
                      )}
                      <button
                        type="button"
                        onClick={() => remove(item._id)}
                        className="mt-2 inline-flex items-center gap-1 text-xs text-muted underline-offset-2 hover:text-ink hover:underline"
                      >
                        <Icon name="close" className="size-3.5" />
                        Remove <span className="sr-only">{item.name}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([label, value]) => (
                  <tr key={label} className="border-b border-line last:border-0 align-top">
                    <th scope="row" className="p-4 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      {label}
                    </th>
                    {columns.map(({ item, result }) => {
                      const product = result.data
                      const variants = (product?.variants || []).filter((variant) => variant.isActive !== false)
                      return (
                        <td key={item._id} className="p-4 text-ink-soft">
                          {product ? value(product, variants) : <Skeleton className="h-4 w-2/3" />}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {columns.length < MAX_COMPARE ? (
        <p className="mt-6 text-sm text-muted">
          You can add {MAX_COMPARE - columns.length} more from the{' '}
          <Link to="/shop" className="font-medium text-ink underline underline-offset-2">
            shop
          </Link>
          .
        </p>
      ) : null}
    </div>
  )
}
