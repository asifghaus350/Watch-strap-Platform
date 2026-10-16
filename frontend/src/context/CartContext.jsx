import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '../api/client'
import { cartApi } from '../api/endpoints'
import { readGuestCart, setGuestQuantity, writeGuestCart } from '../utils/guestCart'
import { useAuth } from './AuthContext'

const CartContext = createContext(null)

const EMPTY_CART = {
  items: [],
  summary: { itemCount: 0, subtotal: 0, discount: 0, shipping: 0, total: 0, amountToFreeShipping: 0, hasIssues: false },
}

const ISSUE_MESSAGES = {
  unavailable: () => 'This strap is no longer available',
  out_of_stock: () => 'This strap is out of stock',
  limited_stock: (line) => `Only ${line.maxQuantity} left in stock`,
}

/**
 * One cart API for the whole app:
 * - logged in: the cart lives on the server (/api/cart)
 * - guest: items live in localStorage and are priced by /api/cart/preview
 * On login the guest cart is merged into the account cart.
 */
export function CartProvider({ children }) {
  const { status, isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const [guestItems, setGuestItems] = useState(readGuestCart)

  const serverCart = useQuery({
    queryKey: ['cart'],
    queryFn: () => cartApi.get().then((envelope) => envelope.data),
    enabled: isAuthenticated,
  })

  const guestCart = useQuery({
    queryKey: ['cartPreview', guestItems],
    queryFn: () => (guestItems.length ? cartApi.preview(guestItems).then((envelope) => envelope.data) : EMPTY_CART),
    enabled: status === 'guest',
    placeholderData: keepPreviousData,
  })

  const saveGuest = useCallback((items) => {
    writeGuestCart(items)
    setGuestItems(items)
  }, [])

  // Move the guest cart into the account once, right after login.
  const merging = useRef(false)
  useEffect(() => {
    if (!isAuthenticated || guestItems.length === 0 || merging.current) return

    merging.current = true
    const items = guestItems
    // Forget the stored guest cart before sending it, so a page load in the
    // middle of the merge cannot send it a second time and double it.
    writeGuestCart([])
    cartApi
      .merge(items)
      .then(async (envelope) => {
        // A cart fetch started at login may still be in flight with the
        // pre-merge cart; cancel it so it cannot overwrite the merged one.
        await queryClient.cancelQueries({ queryKey: ['cart'] })
        queryClient.setQueryData(['cart'], envelope.data)
        saveGuest([])
      })
      .catch(() => {
        // Keep the guest items; the merge is retried on the next login.
        writeGuestCart(items)
      })
      .finally(() => {
        merging.current = false
      })
  }, [isAuthenticated, guestItems, queryClient, saveGuest])

  /** Checks a guest quantity against live stock before saving it. */
  const checkGuestQuantity = useCallback(async (variantId, quantity) => {
    const { data } = await cartApi.preview([{ variantId, quantity }])
    const [line] = data.items

    if (line.issue) throw new ApiError(ISSUE_MESSAGES[line.issue](line), 409)
    if (quantity > line.maxQuantity) throw new ApiError(`You can buy up to ${line.maxQuantity} of each strap`, 409)
  }, [])

  const setServerCart = useCallback((envelope) => queryClient.setQueryData(['cart'], envelope.data), [queryClient])

  const addItem = useCallback(
    async (variantId, quantity = 1) => {
      if (isAuthenticated) return setServerCart(await cartApi.add(variantId, quantity))

      const current = guestItems.find((item) => item.variantId === variantId)?.quantity || 0
      await checkGuestQuantity(variantId, current + quantity)
      saveGuest(setGuestQuantity(guestItems, variantId, current + quantity))
    },
    [isAuthenticated, guestItems, checkGuestQuantity, saveGuest, setServerCart]
  )

  /** Adds a set: every strap or none. items: [{ variantId, quantity }] */
  const addItems = useCallback(
    async (items) => {
      if (isAuthenticated) return setServerCart(await cartApi.addMany(items))

      const next = items.reduce(
        (list, { variantId, quantity }) =>
          setGuestQuantity(list, variantId, (list.find((item) => item.variantId === variantId)?.quantity || 0) + quantity),
        guestItems
      )
      const wanted = next.filter((item) => items.some((added) => added.variantId === item.variantId))
      const { data } = await cartApi.preview(wanted)
      for (const line of data.items) {
        const problem = line.issue
          ? ISSUE_MESSAGES[line.issue](line)
          : line.quantity > line.maxQuantity
            ? `You can buy up to ${line.maxQuantity} of each strap`
            : null
        if (problem) throw new ApiError(line.product ? `${line.product.name}: ${problem}` : problem, 409)
      }
      saveGuest(next)
    },
    [isAuthenticated, guestItems, saveGuest, setServerCart]
  )

  const updateQuantity = useCallback(
    async (variantId, quantity) => {
      if (isAuthenticated) return setServerCart(await cartApi.update(variantId, quantity))

      await checkGuestQuantity(variantId, quantity)
      saveGuest(setGuestQuantity(guestItems, variantId, quantity))
    },
    [isAuthenticated, guestItems, checkGuestQuantity, saveGuest, setServerCart]
  )

  const removeItem = useCallback(
    async (variantId) => {
      if (isAuthenticated) return setServerCart(await cartApi.remove(variantId))
      saveGuest(setGuestQuantity(guestItems, variantId, 0))
    },
    [isAuthenticated, guestItems, saveGuest, setServerCart]
  )

  const active = isAuthenticated ? serverCart : guestCart
  const cart = active.data || (status === 'loading' ? null : EMPTY_CART)

  const value = useMemo(
    () => ({
      cart,
      isLoading: !cart || active.isLoading,
      isError: active.isError,
      error: active.error,
      refetch: active.refetch,
      // Every unit in the cart, including lines that need attention.
      count: cart ? cart.items.reduce((sum, line) => sum + line.quantity, 0) : 0,
      addItem,
      addItems,
      updateQuantity,
      removeItem,
      // Guest checkout (D44) sends the browser cart and empties it once the order is placed.
      guestItems,
      clearGuestCart: () => saveGuest([]),
    }),
    [cart, active.isLoading, active.isError, active.error, active.refetch, addItem, addItems, updateQuantity, removeItem, guestItems, saveGuest]
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside <CartProvider>')
  return context
}
