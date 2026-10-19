import { useQuery } from '@tanstack/react-query'

import { promotionApi } from '../api/endpoints'

/** Offers running now (public). */
export function useLivePromotions() {
  return useQuery({
    queryKey: ['promotions', 'live'],
    queryFn: () => promotionApi.live().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
}

const idsOf = (list = []) => list.map((item) => String(item?._id ?? item))

/**
 * Offers that count this product, with the same scope rule as the server's
 * promotion engine: an empty scope covers every product.
 */
export const promotionsFor = (product, promotions = []) =>
  promotions.filter((promotion) => {
    // Offers are for straps unless they say watches or both (M11).
    const appliesTo = promotion.appliesTo || 'straps'
    if (appliesTo !== 'both' && (appliesTo === 'watches') !== (product.kind === 'watch')) return false
    const { categoryIds = [], collectionIds = [], productIds = [] } = promotion.scope || {}
    if (!categoryIds.length && !collectionIds.length && !productIds.length) return true
    return (
      idsOf(productIds).includes(String(product._id)) ||
      idsOf(product.categoryIds).some((id) => idsOf(categoryIds).includes(id)) ||
      idsOf(product.collectionIds).some((id) => idsOf(collectionIds).includes(id))
    )
  })
