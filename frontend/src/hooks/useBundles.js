import { useQuery } from '@tanstack/react-query'

import { bundleApi } from '../api/endpoints'

/** Live strap sets; with a productId, only the sets that include that strap. */
export function useBundles(productId) {
  return useQuery({
    queryKey: ['bundles', productId ?? 'all'],
    queryFn: () => bundleApi.list({ productId }).then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
}

/** One live set with each strap's colours and sizes. */
export function useBundle(slug) {
  return useQuery({
    queryKey: ['bundles', 'slug', slug],
    queryFn: () => bundleApi.bySlug(slug).then((envelope) => envelope.data),
    enabled: Boolean(slug),
  })
}
