import { useQuery, useQueryClient } from '@tanstack/react-query'

import { myWatchesApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'

/** The signed-in customer's saved watches (empty for guests). */
export function useMyWatches() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['myWatches'],
    queryFn: () => myWatchesApi.list().then((envelope) => envelope.data),
    enabled: isAuthenticated,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['myWatches'] })
    queryClient.invalidateQueries({ queryKey: ['myWatchFits'] })
  }

  return {
    watches: query.data || [],
    isLoading: isAuthenticated && query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    add: async (body) => {
      const { data } = await myWatchesApi.add(body)
      refresh()
      return data
    },
    rename: async (id, nickname) => {
      await myWatchesApi.rename(id, nickname)
      refresh()
    },
    remove: async (id) => {
      await myWatchesApi.remove(id)
      refresh()
    },
  }
}

/** The Find My Strap address for a saved watch. */
export const finderLink = (watch) =>
  `/find-my-strap?${new URLSearchParams(watch.finder.lugWidth && !watch.finder.brand ? { by: 'width', ...watch.finder } : watch.finder)}`

/** Whether a saved watch is exactly the current Find My Strap selection. */
export const sameWatch = (watch, selection) =>
  ['brand', 'series', 'model', 'size'].every((key) => (watch.finder[key] || '') === (selection[key] || '')) &&
  (!watch.finder.lugWidth || watch.finder.lugWidth === selection.lugWidth)
