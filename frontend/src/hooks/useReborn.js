import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { rebornApi } from '../api/endpoints'

/** Watch Reborn storefront data (M11 Part 2). */
const dataOf = (envelope) => envelope.data

/** A listing page: { data: cards, meta: { total, totalPages, facets } }. */
export const useRebornWatches = (query) =>
  useQuery({
    queryKey: ['reborn', 'watches', query],
    queryFn: () => rebornApi.watches(query),
    placeholderData: keepPreviousData,
  })

export const useRebornHome = () => useQuery({ queryKey: ['reborn', 'home'], queryFn: () => rebornApi.home().then(dataOf) })

/** Brands with watches on sale (also used by the menu, so kept for 10 minutes). */
export const useRebornBrands = ({ enabled = true } = {}) =>
  useQuery({ queryKey: ['reborn', 'brands'], queryFn: () => rebornApi.brands().then(dataOf), staleTime: 10 * 60 * 1000, enabled })

/** One watch with straps that fit, recommendations and what was bought with it (Part 3). */
export const useRebornWatch = (slug) =>
  useQuery({ queryKey: ['reborn', 'watch', slug], queryFn: () => rebornApi.watch(slug).then(dataOf), enabled: Boolean(slug), retry: false })

export const useRebornBrand = (slug) =>
  useQuery({ queryKey: ['reborn', 'brand', slug], queryFn: () => rebornApi.brand(slug).then(dataOf), enabled: Boolean(slug), retry: false })

export const usePromoTiles = (placement) =>
  useQuery({
    queryKey: ['reborn', 'tiles', placement],
    queryFn: () => rebornApi.tiles(placement).then(dataOf),
    enabled: Boolean(placement),
    staleTime: 5 * 60 * 1000,
  })
