import { Fragment } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import Pagination from '../../components/common/Pagination'
import { Button, EmptyState, ErrorState, SectionHeading, Skeleton } from '../../components/common/ui'
import { ProductGrid } from '../../components/product/ProductCard'
import { useStrapSearch, useWatchBrands, useWatchModels, useWatchSeries, useWatchSizes } from '../../hooks/queries'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useSeo } from '../../hooks/useSeo'
import NotFoundPage from './NotFoundPage'
import { watchLabel } from '../../utils/watchLabel'

const PAGE_SIZE = 12

function Breadcrumbs({ trail }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map(({ label, to }, index) => (
          <Fragment key={label}>
            {index > 0 ? <li aria-hidden="true">/</li> : null}
            <li>
              {to ? (
                <Link to={to} className="hover:text-ink">
                  {label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink">
                  {label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}

/** Links to the next level down: series of a brand, models of a series, sizes of a model. */
function ChoiceLinks({ label, items }) {
  if (!items.length) return null
  return (
    <section aria-label={label} className="mt-8">
      <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">{label}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              aria-current={item.active ? 'true' : undefined}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
                item.active ? 'border-ink bg-ink text-paper' : 'border-line bg-surface hover:border-ink'
              }`}
            >
              {item.label}
              {item.note ? <span className={item.active ? 'text-paper/70' : 'text-muted'}>{item.note}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Straps that fit the watch chosen so far, with a link to refine them in Find My Strap. */
function FittingStraps({ params, title }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const page = Number(searchParams.get('page')) || 1
  const search = useStrapSearch({ ...params, page, limit: PAGE_SIZE }, { enabled: true })
  const result = search.data?.data
  const meta = search.data?.meta
  const finder = `/find-my-strap?${new URLSearchParams(params)}`

  return (
    <section className="mt-12">
      <SectionHeading eyebrow="Guaranteed fit" title={title} action={{ label: 'Refine', to: finder }} />
      {search.isError ? (
        <ErrorState error={search.error} onRetry={search.refetch} />
      ) : !search.isLoading && !result?.items.length ? (
        <EmptyState
          title="No straps for this watch yet"
          text="We are adding more fittings. Find My Strap can also search by lug width."
          action={<Button to="/find-my-strap">Open Find My Strap</Button>}
        />
      ) : (
        <>
          {meta?.total ? (
            <p className="mb-6 text-sm text-muted">{meta.total === 1 ? '1 strap fits' : `${meta.total} straps fit`}</p>
          ) : null}
          <ProductGrid products={result?.items || []} loading={search.isLoading} skeletonCount={8} />
          <Pagination
            page={page}
            totalPages={meta?.totalPages}
            onChange={(next) => {
              const nextParams = new URLSearchParams(searchParams)
              nextParams.set('page', String(next))
              setSearchParams(nextParams)
            }}
          />
        </>
      )}
    </section>
  )
}

function PageSkeleton() {
  return (
    <div className="container-page space-y-4 py-10">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}

/** /watches: every brand, smartwatches first. */
export function WatchesIndexPage() {
  useDocumentTitle('Straps by watch')
  const brands = useWatchBrands()

  if (brands.isError) {
    return (
      <div className="container-page py-10">
        <ErrorState error={brands.error} onRetry={brands.refetch} />
      </div>
    )
  }
  if (brands.isLoading) return <PageSkeleton />

  const groups = [
    ['Smartwatches', brands.data.filter((brand) => brand.type === 'smart')],
    ['Watches', brands.data.filter((brand) => brand.type === 'traditional')],
  ]

  return (
    <div className="container-page py-10">
      <Breadcrumbs trail={[{ label: 'Home', to: '/' }, { label: 'Straps by watch' }]} />
      <h1 className="text-3xl sm:text-4xl">Straps by watch</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Pick your watch brand to see the straps made to fit it.</p>
      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="mt-10">
            <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">{label}</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((brand) => (
                <li key={brand._id}>
                  <Link
                    to={`/watches/${brand.slug}`}
                    className="group flex items-center justify-between rounded-card border border-line bg-surface px-5 py-5 transition hover:border-ink"
                  >
                    <span className="font-display text-lg">{brand.name}</span>
                    <Icon
                      name="arrowRight"
                      className="size-4 text-muted transition group-hover:translate-x-1 group-hover:text-ink"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  )
}

/**
 * /watches/:brand, /watches/:brand/:series and /watches/:brand/:series/:model.
 * Each level links to the next and lists the straps that fit. Smartwatch
 * bands are matched to the watch, so every level can list them; straps for
 * other watches fit by lug width, which is known once the model (and its
 * case size) is chosen.
 */
export function WatchPage() {
  const { brand: brandSlug, series: seriesSlug, model: modelSlug } = useParams()
  const [searchParams] = useSearchParams()

  const brands = useWatchBrands()
  const brand = brands.data?.find((item) => item.slug === brandSlug)
  const seriesList = useWatchSeries(brand?._id)
  const series = seriesSlug ? seriesList.data?.find((item) => item.slug === seriesSlug) : undefined
  const models = useWatchModels(series?._id)
  const model = modelSlug ? models.data?.find((item) => item.slug === modelSlug) : undefined
  const sizes = useWatchSizes(model?._id)

  const explicit = brand?.compatibilityMode === 'explicit'
  // "Apple Watch Series 9", not "Apple Apple Watch Series 9 Series 9".
  const watchName = brand ? watchLabel({ brand: brand.name, series: series?.name, model: model?.name }) : ''
  const heading = watchName ? `${watchName} straps` : ''
  useSeo({
    title: heading || 'Watch straps',
    description: watchName ? `Straps that fit the ${watchName}: leather, rubber, nylon and more, matched by lug width or connector.` : undefined,
  })

  const levels = [brands, seriesSlug ? seriesList : null, modelSlug ? models : null].filter(Boolean)
  const failed = levels.find((query) => query.isError)
  if (failed) {
    return (
      <div className="container-page py-10">
        <ErrorState error={failed.error} onRetry={failed.refetch} />
      </div>
    )
  }
  if (brands.isLoading || (seriesSlug && seriesList.isLoading) || (modelSlug && models.isLoading)) return <PageSkeleton />
  if (!brand || (seriesSlug && !series) || (modelSlug && !model)) return <NotFoundPage title="Watch not found" />

  const base = `/watches/${brand.slug}`
  const trail = [
    { label: 'Home', to: '/' },
    { label: 'Straps by watch', to: '/watches' },
    { label: brand.name, to: series ? base : undefined },
  ]
  if (series) trail.push({ label: series.name, to: model ? `${base}/${series.slug}` : undefined })
  if (model) trail.push({ label: model.name })

  // The case size: chosen in the URL, otherwise the only one (or the first,
  // for lug-width watches, since their straps depend on it).
  const sizeList = sizes.data || []
  const sizeLabel = searchParams.get('size')
  const size = sizeList.find((item) => item.label === sizeLabel) ?? (explicit && sizeList.length > 1 ? undefined : sizeList[0])

  let choices
  if (model) {
    choices = (
      <ChoiceLinks
        label="Case size"
        items={[
          ...(explicit && sizeList.length > 1
            ? [{ label: 'All sizes', to: `${base}/${series.slug}/${model.slug}`, active: !size }]
            : []),
          ...sizeList.map((item) => ({
            label: item.label,
            note: !explicit && item.lugWidthId ? `${item.lugWidthId.label} lugs` : undefined,
            to: `${base}/${series.slug}/${model.slug}?size=${encodeURIComponent(item.label)}`,
            active: size?._id === item._id,
          })),
        ]}
      />
    )
  } else if (series) {
    choices = (
      <ChoiceLinks
        label="Choose your model"
        items={(models.data || []).map((item) => ({ label: item.name, to: `${base}/${series.slug}/${item.slug}` }))}
      />
    )
  } else {
    choices = (
      <ChoiceLinks
        label="Choose your series"
        items={(seriesList.data || []).map((item) => ({ label: item.name, to: `${base}/${item.slug}` }))}
      />
    )
  }

  // Lug-width watches list straps once the size (and so the lug width) is known.
  const canList = explicit || (model && sizes.isSuccess && size?.lugWidthId)
  const params = { brand: brand.slug }
  if (series) params.series = series.slug
  if (model) params.model = model.slug
  if (model && size) params.size = size.label

  return (
    <div className="container-page py-10">
      <Breadcrumbs trail={trail} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">
        {explicit ? 'Smartwatch bands' : 'Watch straps'}
      </p>
      <h1 className="mt-2 text-3xl sm:text-4xl">{heading}</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">
        {explicit
          ? `Every band here is made for ${watchName}${size ? ` (${size.label} case)` : ''}, so it locks in without adapters.`
          : model && size?.lugWidthId
            ? `The ${size.label} ${model.name} has ${size.lugWidthId.label} lugs. Every strap below is ${size.lugWidthId.label} wide and fits with standard spring bars.`
            : `${brand.name} straps fit by lug width. Choose your ${series ? 'model' : 'series'} and we show the straps that fit it.`}
      </p>

      {choices}

      {model && sizes.isSuccess && !explicit && !size?.lugWidthId ? (
        <p className="mt-8 rounded-card border border-line bg-surface p-5 text-sm text-ink-soft">
          We do not know the lug width of this watch yet.{' '}
          <Link to="/find-my-strap" className="font-medium text-ink underline underline-offset-2">
            Search by lug width
          </Link>{' '}
          instead.
        </p>
      ) : null}

      {canList ? (
        <FittingStraps key={JSON.stringify(params)} params={params} title={explicit ? 'Bands that fit' : 'Straps that fit'} />
      ) : null}
    </div>
  )
}
