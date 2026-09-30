import { useQuery, useQueryClient } from '@tanstack/react-query'

import { adminCatalogApi } from '../../api/endpoints'

export const catalogListKey = (resource) => ['admin', 'catalog', resource]

/** One reference list (categories, colors…), inactive records included. */
export function useCatalogList(resource) {
  return useQuery({
    queryKey: catalogListKey(resource),
    queryFn: () => adminCatalogApi.list(resource).then((envelope) => envelope.data),
    staleTime: 60 * 1000,
  })
}

// The storefront's cache key for the same list (menus and filters use it).
const STORE_KEYS = {
  categories: 'categories',
  collections: 'collections',
  materials: 'materials',
  colors: 'colors',
  'lug-widths': 'lugWidths',
}

/** Refetch a reference list after it changes, in the admin and in the storefront. */
export function useRefreshCatalog() {
  const queryClient = useQueryClient()
  return (resource) => {
    queryClient.invalidateQueries({ queryKey: catalogListKey(resource) })
    queryClient.invalidateQueries({ queryKey: [STORE_KEYS[resource]] })
  }
}
