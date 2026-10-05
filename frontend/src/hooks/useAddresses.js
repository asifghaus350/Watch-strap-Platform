import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { addressApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'

/** The customer's saved addresses and the actions on them. */
export function useAddresses() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['addresses'],
    queryFn: () => addressApi.list().then((envelope) => envelope.data),
    enabled: isAuthenticated,
  })

  // Any change can move the default flag, so the whole list is refetched.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['addresses'] })

  const save = useMutation({
    mutationFn: ({ id, values }) => (id ? addressApi.update(id, values) : addressApi.create(values)),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id) => addressApi.remove(id), onSuccess: refresh })
  const setDefault = useMutation({ mutationFn: (id) => addressApi.setDefault(id), onSuccess: refresh })

  return {
    items: query.data || [],
    isLoading: isAuthenticated && query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    save: (id, values) => save.mutateAsync({ id, values }),
    remove: (id) => remove.mutateAsync(id),
    setDefault: (id) => setDefault.mutateAsync(id),
  }
}
