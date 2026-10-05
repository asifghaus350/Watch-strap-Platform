import { useWatchBrands, useWatchModels, useWatchSeries, useWatchSizes } from '../../hooks/queries'
import Icon from '../common/Icon'
import { Button, Skeleton } from '../common/ui'

function Step({ number, title, done, summary, onReset, children }) {
  return (
    <section className="rounded-card border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 font-sans text-sm font-semibold">
          <span
            className={`flex size-7 items-center justify-center rounded-full text-xs ${
              done ? 'bg-forest text-white' : 'bg-sand text-ink'
            }`}
          >
            {done ? <Icon name="check" className="size-4" /> : number}
          </span>
          {title}
          {done && summary ? <span className="font-normal text-ink-soft">· {summary}</span> : null}
        </h2>
        {done && onReset ? (
          <button type="button" onClick={onReset} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
            Change
          </button>
        ) : null}
      </div>
      {!done && children ? <div className="mt-4">{children}</div> : null}
    </section>
  )
}

/** Shown in place of a list that failed to load. */
export function ChoicesError({ query, what }) {
  return (
    <div role="alert" className="rounded-lg border border-sale/30 bg-sale/5 px-4 py-3 text-sm">
      <p>We could not load the {what}.</p>
      <Button variant="outline" size="sm" className="mt-2" onClick={() => query.refetch()}>
        Try again
      </Button>
    </div>
  )
}

function Choices({ items, loading, error, onPick, label = (item) => item.name, grid = 'grid-cols-2 sm:grid-cols-3' }) {
  if (error) return error
  if (loading) {
    return (
      <div className={`grid gap-2 ${grid}`}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    )
  }

  if (!items.length) return <p className="text-sm text-muted">Nothing listed here yet.</p>

  return (
    <div className={`grid gap-2 ${grid}`}>
      {items.map((item) => (
        <button
          key={item._id}
          type="button"
          onClick={() => onPick(item)}
          className="min-h-12 rounded-lg border border-line px-4 py-3 text-left text-sm font-medium transition hover:border-ink hover:bg-paper"
        >
          {label(item)}
        </button>
      ))}
    </div>
  )
}

/**
 * Brand → series → model → size, driven by slugs in the URL. Each level
 * is resolved to its id through the list above it, so a shared link
 * rebuilds the whole selection.
 *
 * `selection` holds slugs ({ brand, series, model, size }); `onChange`
 * receives a partial update where deeper levels are cleared.
 */
export default function WatchPicker({ selection, onChange }) {
  const brands = useWatchBrands()
  const brand = brands.data?.find((b) => b.slug === selection.brand)

  const series = useWatchSeries(brand?._id)
  const currentSeries = series.data?.find((s) => s.slug === selection.series)

  const models = useWatchModels(currentSeries?._id)
  const model = models.data?.find((m) => m.slug === selection.model)

  const sizes = useWatchSizes(model?._id)
  const size = sizes.data?.find((s) => s.label === selection.size)

  const smart = (brands.data || []).filter((b) => b.type === 'smart')
  const traditional = (brands.data || []).filter((b) => b.type === 'traditional')

  return (
    <div className="space-y-3">
      <Step
        number={1}
        title="Brand"
        done={Boolean(brand)}
        summary={brand?.name}
        onReset={() => onChange({ brand: null, series: null, model: null, size: null })}
      >
        {smart.length ? <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Smartwatches</p> : null}
        <Choices items={smart} loading={brands.isLoading} error={brands.isError ? <ChoicesError query={brands} what="watch brands" /> : null} onPick={(b) => onChange({ brand: b.slug, series: null, model: null, size: null })} />
        {traditional.length ? (
          <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wider text-muted">Watches</p>
        ) : null}
        <Choices items={traditional} loading={false} onPick={(b) => onChange({ brand: b.slug, series: null, model: null, size: null })} />
      </Step>

      {brand ? (
        <Step
          number={2}
          title="Series"
          done={Boolean(currentSeries)}
          summary={currentSeries?.name}
          onReset={() => onChange({ series: null, model: null, size: null })}
        >
          <Choices items={series.data || []} loading={series.isLoading} error={series.isError ? <ChoicesError query={series} what="series" /> : null} onPick={(s) => onChange({ series: s.slug, model: null, size: null })} />
        </Step>
      ) : null}

      {currentSeries ? (
        <Step
          number={3}
          title="Model"
          done={Boolean(model)}
          summary={model?.name}
          onReset={() => onChange({ model: null, size: null })}
        >
          <Choices items={models.data || []} loading={models.isLoading} error={models.isError ? <ChoicesError query={models} what="models" /> : null} onPick={(m) => onChange({ model: m.slug, size: null })} />
        </Step>
      ) : null}

      {model ? (
        <Step number={4} title="Case size" done={Boolean(size)} summary={size?.label} onReset={() => onChange({ size: null })}>
          <Choices
            items={sizes.data || []}
            loading={sizes.isLoading}
            error={sizes.isError ? <ChoicesError query={sizes} what="case sizes" /> : null}
            label={(s) => s.label}
            grid="grid-cols-3 sm:grid-cols-4"
            onPick={(s) => onChange({ size: s.label })}
          />
          {brand.compatibilityMode === 'explicit' ? (
            <p className="mt-3 text-xs text-muted">Not sure of the size? Results below show straps for every size.</p>
          ) : null}
        </Step>
      ) : null}
    </div>
  )
}
