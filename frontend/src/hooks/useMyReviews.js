import { useQuery, useQueryClient } from '@tanstack/react-query'

import { reviewApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'

/** The customer's own reviews, and a lookup by order item. */
export function useMyReviews() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['myReviews'],
    queryFn: () => reviewApi.mine().then((envelope) => envelope.data),
    enabled: isAuthenticated,
  })

  const reviews = query.data || []

  return {
    reviews,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    /** The review of one item of one order, if written. */
    find: (orderId, variantId) =>
      reviews.find((review) => String(review.orderId) === String(orderId) && String(review.variantId) === String(variantId)),
    refresh: () => queryClient.invalidateQueries({ queryKey: ['myReviews'] }),
  }
}
