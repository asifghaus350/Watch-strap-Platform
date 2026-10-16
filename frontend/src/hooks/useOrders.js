import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { orderApi } from '../api/endpoints'

/** The customer's orders, newest first, one page at a time. */
export function useOrders(page = 1, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['orders', page],
    queryFn: () => orderApi.list({ page, limit: 10 }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useOrder(id) {
  return useQuery({
    queryKey: ['order', id],
    queryFn: () => orderApi.get(id, { guestLink: true }).then((envelope) => envelope.data),
    enabled: Boolean(id),
  })
}

export function useCancelOrder(id) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (reason) => orderApi.cancel(id, reason).then((envelope) => envelope.data),
    onSuccess: (order) => {
      queryClient.setQueryData(['order', id], order)
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}
