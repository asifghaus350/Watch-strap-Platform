import { Link } from 'react-router-dom'

import Icon from '../common/Icon'
import { useBundles } from '../../hooks/useBundles'
import { formatPrice } from '../../utils/format'

/** "Save with a set" on a product page: the live sets that include this strap. */
export default function ProductSets({ product }) {
  const { data: bundles = [] } = useBundles(product._id)
  if (!bundles.length) return null

  return (
    <section className="mt-4 rounded-lg border border-line p-3" aria-label="Save with a set">
      <p className="text-sm font-medium">Save with a set</p>
      <ul className="mt-2 space-y-2">
        {bundles.map((bundle) => {
          const others = bundle.products.filter((item) => item._id !== product._id).map((item) => item.name)
          return (
            <li key={bundle._id}>
              <Link to={`/sets/${bundle.slug}`} className="group flex items-start gap-2.5 text-sm">
                <Icon name="layers" className="mt-0.5 size-4 shrink-0 text-cognac" />
                <span>
                  <span className="font-medium group-hover:underline">{bundle.name}</span>
                  <span className="block text-xs text-ink-soft">
                    With {others.join(' and ')}: {bundle.products.length === 2 ? 'both' : `all ${bundle.products.length}`} for {formatPrice(bundle.price)}
                    {bundle.saving ? `, save ${formatPrice(bundle.saving)}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
