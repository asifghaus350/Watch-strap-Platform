import { Link } from 'react-router-dom'

import { useVariantFits } from '../../hooks/queries'
import Icon from '../common/Icon'
import { Skeleton } from '../common/ui'

const watchLabel = ({ brand, series, model, size }) =>
  [brand?.name, model?.name || series?.name, size?.label].filter(Boolean).join(' ')

/**
 * "Fits" box for the selected variant: the lug width for standard straps
 * and the exact watches for mapped (smartwatch) straps.
 */
export default function FitsList({ variantId }) {
  const { data, isLoading } = useVariantFits(variantId)

  if (isLoading) return <Skeleton className="h-20 w-full" />
  if (!data) return null

  const { lugWidth, watches } = data

  return (
    <div className="rounded-card border border-forest/20 bg-forest-soft/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-forest">
        <Icon name="check" className="size-4" />
        Fits
      </p>
      <ul className="mt-2 space-y-1 text-sm text-ink-soft">
        {lugWidth ? (
          <li>
            Any watch with{' '}
            <Link to={`/shop?lugWidth=${lugWidth.label}`} className="font-medium text-ink underline underline-offset-2">
              {lugWidth.label} lugs
            </Link>
          </li>
        ) : null}
        {watches.map((watch, index) => (
          <li key={index}>
            {watchLabel(watch)}
            {watch.scope !== 'size' ? <span className="text-muted"> (all sizes)</span> : null}
          </li>
        ))}
        {!lugWidth && watches.length === 0 ? <li>Fit details are being added.</li> : null}
      </ul>
      <Link to="/find-my-strap" className="mt-3 inline-block text-xs font-medium text-forest underline underline-offset-2">
        Not sure? Check your watch
      </Link>
    </div>
  )
}
