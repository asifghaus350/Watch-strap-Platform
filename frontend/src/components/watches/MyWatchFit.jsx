import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { myWatchesApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import Icon from '../common/Icon'

const STATES = {
  true: { icon: 'check', text: 'Fits', className: 'text-forest' },
  false: { icon: 'close', text: 'Does not fit', className: 'text-sale' },
  null: { icon: 'help', text: 'Lug width not known', className: 'text-muted' },
}

/** On a product page: does the chosen strap fit each of the customer's saved watches? */
export default function MyWatchFit({ variantId }) {
  const { isAuthenticated } = useAuth()
  const fits = useQuery({
    queryKey: ['myWatchFits', variantId],
    queryFn: () => myWatchesApi.fits(variantId).then((envelope) => envelope.data),
    enabled: isAuthenticated && Boolean(variantId),
  })

  if (!isAuthenticated) return null
  if (!fits.data?.length) {
    return fits.isSuccess ? (
      <p className="text-sm text-ink-soft">
        <Link to="/account/watches" className="font-medium text-ink underline underline-offset-2">
          Save your watch
        </Link>{' '}
        and we will tell you if a strap fits it.
      </p>
    ) : null
  }

  return (
    <section aria-label="Your watches" className="rounded-card border border-line bg-surface p-4">
      <p className="text-sm font-medium">Your watches</p>
      <ul className="mt-2 space-y-1.5">
        {fits.data.map(({ watch, fits: fit }) => {
          const state = STATES[String(fit)]
          return (
            <li key={watch._id} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 text-ink-soft">
                {watch.nickname ? <span className="font-medium text-ink">{watch.nickname} · </span> : null}
                {watch.label}
              </span>
              <span className={`flex shrink-0 items-center gap-1 font-medium ${state.className}`}>
                <Icon name={state.icon} className="size-4" />
                {state.text}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
