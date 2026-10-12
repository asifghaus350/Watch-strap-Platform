import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { productApi } from '../../api/endpoints'
import { readRecent } from '../../utils/recentlyViewed'
import { SectionHeading } from '../common/ui'
import { ProductGrid } from './ProductCard'

/**
 * Straps this browser looked at recently, newest first. `excludeId`
 * leaves out the product on screen. Hidden while there is nothing to show.
 */
export default function RecentlyViewed({ excludeId, limit = 4, title = 'Recently viewed' }) {
  // Read once per mount, so viewing this page does not reshuffle the list under the reader.
  const [ids] = useState(() =>
    readRecent()
      .filter((id) => id !== excludeId)
      .slice(0, limit),
  )
  const products = useQuery({
    queryKey: ['recentlyViewed', ids],
    queryFn: () => productApi.list({ ids: ids.join(','), limit: ids.length }).then((envelope) => envelope.data),
    enabled: ids.length > 0,
    staleTime: 60 * 1000,
  })

  if (!ids.length || !products.data?.length) return null
  // Keep the newest-first order (the API sorts its own way); unknown or removed straps drop out.
  const byId = new Map(products.data.map((product) => [product._id, product]))
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean)

  return (
    <section className="mt-16" aria-label={title}>
      <SectionHeading title={title} />
      <ProductGrid products={ordered} />
    </section>
  )
}
