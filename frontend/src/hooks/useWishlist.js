import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { wishlistApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'

/** Saved products for the logged-in customer, plus a toggle. */
export function useWishlist() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => wishlistApi.get().then((envelope) => envelope.data),
    enabled: isAuthenticated,
  })

  const toggle = useMutation({
    mutationFn: ({ productId, saved }) =>
      (saved ? wishlistApi.remove(productId) : wishlistApi.add(productId)).then((envelope) => envelope.data),
    onSuccess: (items) => queryClient.setQueryData(['wishlist'], items),
  })

  const items = query.data || []

  return {
    items,
    isLoading: isAuthenticated && query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    isSaved: (productId) => items.some((item) => item._id === productId),
    toggle: (productId) => toggle.mutateAsync({ productId, saved: items.some((item) => item._id === productId) }),
    isToggling: toggle.isPending,
  }
}
