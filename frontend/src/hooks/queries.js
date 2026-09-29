import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { catalogApi, compatibilityApi, productApi, watchApi } from '../api/endpoints'

/** Reference data changes rarely: keep it for 10 minutes. */
const REFERENCE = { staleTime: 10 * 60 * 1000 }

const dataOf = (envelope) => envelope.data

export const useStrapTypes = () =>
  useQuery({
    queryKey: ['categories', 'strapType'],
    queryFn: () => catalogApi.categories({ type: 'strapType' }).then(dataOf),
    ...REFERENCE,
  })

export const useCollections = () =>
  useQuery({ queryKey: ['collections'], queryFn: () => catalogApi.collections().then(dataOf), ...REFERENCE })

export const useMaterials = () =>
  useQuery({ queryKey: ['materials'], queryFn: () => catalogApi.materials().then(dataOf), ...REFERENCE })

export const useColors = () =>
  useQuery({ queryKey: ['colors'], queryFn: () => catalogApi.colors().then(dataOf), ...REFERENCE })

export const useLugWidths = () =>
  useQuery({ queryKey: ['lugWidths'], queryFn: () => catalogApi.lugWidths().then(dataOf), ...REFERENCE })

export const useWatchBrands = () =>
  useQuery({ queryKey: ['watchBrands'], queryFn: () => watchApi.brands().then(dataOf), ...REFERENCE })

export const useWatchSeries = (brandId) =>
  useQuery({
    queryKey: ['watchSeries', brandId],
    queryFn: () => watchApi.series(brandId).then(dataOf),
    enabled: Boolean(brandId),
    ...REFERENCE,
  })

export const useWatchModels = (seriesId) =>
  useQuery({
    queryKey: ['watchModels', seriesId],
    queryFn: () => watchApi.models(seriesId).then(dataOf),
    enabled: Boolean(seriesId),
    ...REFERENCE,
  })

export const useWatchSizes = (modelId) =>
  useQuery({
    queryKey: ['watchSizes', modelId],
    queryFn: () => watchApi.sizes(modelId).then(dataOf),
    enabled: Boolean(modelId),
    ...REFERENCE,
  })

/** Product listing; keeps the previous page on screen while the next loads. */
export const useProducts = (params) =>
  useQuery({
    queryKey: ['products', params],
    queryFn: () => productApi.list(params),
    placeholderData: keepPreviousData,
  })

export const useProduct = (slug) =>
  useQuery({
    queryKey: ['product', slug],
    queryFn: () => productApi.bySlug(slug).then(dataOf),
    enabled: Boolean(slug),
  })

export const useVariantFits = (variantId) =>
  useQuery({
    queryKey: ['variantFits', variantId],
    queryFn: () => productApi.variantFits(variantId).then(dataOf),
    enabled: Boolean(variantId),
    ...REFERENCE,
  })

export const useStrapSearch = (params, { enabled }) =>
  useQuery({
    queryKey: ['strapSearch', params],
    queryFn: () => compatibilityApi.search(params),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  })
